import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Camera as CameraIcon,
  Image as ImageIcon,
  QrCode,
  Scan,
  Volume2,
  VolumeX,
  Receipt as ReceiptIcon,
  Boxes,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  FileText,
  ArrowRight,
  RefreshCw,
  Plus,
  Loader2,
  Eye,
  Wifi,
  Mail,
  Phone,
  Copy,
  Check,
  Flashlight,
} from 'lucide-react';
import { CameraSource } from '@capacitor/camera';
import { Html5Qrcode } from 'html5-qrcode';
import {
  scanQrWithCapacitorCamera,
  parseScannedQrText,
  ScannedQrResult,
} from '../utils/qrScannerService';
import { detectTorchAvailability, setScannerTorch } from '../utils/torchService';
import { Receipt, InventoryProduct, QRCodeHostedPage } from '../types';
import { formatCurrency } from '../utils/currencies';
import { shouldTriggerLowStockAlert } from '../utils/unitConversion';

interface QrCodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenReceipt?: (receipt: Receipt) => void;
  onOpenCustomerPage?: (
    page: QRCodeHostedPage,
    tab?: 'menu' | 'photos' | 'about' | 'menu-images',
    itemId?: string,
    photoId?: string
  ) => void;
  onOpenInventoryProduct?: (product: InventoryProduct) => void;
  onCreateReceiptWithItem?: (item: { name: string; unitPrice: number; quantity: number }) => void;
  onCreateInvoiceWithItem?: (item: { name: string; unitPrice: number; quantity: number }) => void;
}

export const QrCodeScannerModal: React.FC<QrCodeScannerModalProps> = ({
  isOpen,
  onClose,
  onOpenReceipt,
  onOpenCustomerPage,
  onOpenInventoryProduct,
  onCreateReceiptWithItem,
  onCreateInvoiceWithItem,
}) => {
  const [activeTab, setActiveTab] = useState<'live' | 'native'>('live');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<ScannedQrResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isTorchOn, setIsTorchOn] = useState<boolean>(false);
  const [torchNotice, setTorchNotice] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const html5ScannerRef = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const containerId = 'qr-unified-scanner-viewport';

  const playBeep = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.18);
    } catch {
      // Audio playback failsafe
    }
  };

  const handleDecodedText = async (decodedText: string) => {
    if (!decodedText || isProcessing) return;
    setIsProcessing(true);
    playBeep();
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.([40, 40, 40]);
      }
    } catch {}

    try {
      const result = await parseScannedQrText(decodedText);
      if (isMountedRef.current) {
        setScanResult(result);
        stopLiveScanner();
      }
    } catch (err) {
      console.warn('[QR Modal] Parsing error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsProcessing(false);
      }
    }
  };

  const startLiveScanner = async () => {
    setCameraError(null);
    try {
      if (!html5ScannerRef.current) {
        html5ScannerRef.current = new Html5Qrcode(containerId);
      }
      setIsScanning(true);
      await html5ScannerRef.current.start(
        { facingMode: 'environment' },
        {
          fps: 12,
          videoConstraints: {
            facingMode: 'environment',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        (decodedText) => {
          handleDecodedText(decodedText);
        },
        () => {
          // ignore frame errors
        }
      );

      // Apply continuous autofocus on active camera video tracks where supported
      try {
        const videoEl = document.querySelector(`#${containerId} video`) as HTMLVideoElement | null;
        const stream = videoEl?.srcObject as MediaStream | null;
        const tracks = stream?.getVideoTracks() || [];
        for (const track of tracks) {
          const caps = track.getCapabilities?.() as { focusMode?: string[] } | undefined;
          if (!caps?.focusMode || caps.focusMode.includes('continuous')) {
            await track.applyConstraints({
              advanced: [{ focusMode: 'continuous' } as unknown as MediaTrackConstraintSet],
            });
          }
        }
      } catch {
        // Ignore if continuous autofocus constraint is unsupported on this device
      }

      // Probe torch capability on track start
      try {
        await detectTorchAvailability(html5ScannerRef.current, containerId);
      } catch {}
    } catch (err: any) {
      console.warn('[QR Modal] Live camera start note:', err);
      setIsScanning(false);
      setCameraError(err?.message || 'Unable to access live camera feed. Use Camera button below.');
    }
  };

  const stopLiveScanner = async () => {
    if (isTorchOn) {
      await setScannerTorch(false, html5ScannerRef.current, containerId);
      setIsTorchOn(false);
    }
    if (html5ScannerRef.current && html5ScannerRef.current.isScanning) {
      try {
        await html5ScannerRef.current.stop();
        await html5ScannerRef.current.clear();
      } catch {}
    }
    setIsScanning(false);
  };

  const toggleTorch = async () => {
    const next = !isTorchOn;
    const res = await setScannerTorch(next, html5ScannerRef.current, containerId);
    if (res.success) {
      setIsTorchOn(next);
      setTorchNotice(null);
    } else {
      setTorchNotice(res.error || 'Torch is unavailable on this camera.');
      setTimeout(() => {
        setTorchNotice((prev) => (prev === (res.error || 'Torch is unavailable on this camera.') ? null : prev));
      }, 3000);
    }
  };

  // Capacitor Camera Capture
  const handleScanWithCapacitorCamera = async (source: CameraSource) => {
    await stopLiveScanner();
    setIsProcessing(true);
    setCameraError(null);

    const { text, error } = await scanQrWithCapacitorCamera(source);
    setIsProcessing(false);

    if (text) {
      handleDecodedText(text);
    } else if (error) {
      setCameraError(error);
    }
  };

  const handleResetScan = () => {
    setScanResult(null);
    setCameraError(null);
    startLiveScanner();
  };

  useEffect(() => {
    isMountedRef.current = true;
    if (isOpen) {
      setScanResult(null);
      setCameraError(null);
      const timer = setTimeout(() => {
        startLiveScanner();
      }, 250);
      return () => {
        clearTimeout(timer);
        stopLiveScanner();
      };
    } else {
      stopLiveScanner();
    }
    return () => {
      isMountedRef.current = false;
      stopLiveScanner();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
        {/* HEADER */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center border border-teal-500/20">
              <Scan className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Scan QR Code
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Receipts, Customer Hubs & Stock
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!scanResult && (
              <button
                id="btn-qr-scanner-torch"
                type="button"
                onClick={toggleTorch}
                className={`h-9 px-2.5 rounded-xl flex items-center justify-center gap-1 text-xs font-bold transition border ${
                  isTorchOn
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm shadow-amber-500/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title={isTorchOn ? 'Turn Off Torch' : 'Turn On Torch'}
              >
                <Flashlight className="w-4 h-4" />
                <span>{isTorchOn ? 'On' : 'Torch'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title={soundEnabled ? 'Mute sound' : 'Enable sound'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CONTENT */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!scanResult ? (
            <>
              {/* LIVE VIEWFINDER CONTAINER */}
              <div className="relative w-full aspect-square max-w-[320px] mx-auto rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-inner flex items-center justify-center">
                <div
                  id={containerId}
                  className="w-full h-full object-cover [&_video]:w-full [&_video]:h-full [&_video]:object-cover [&_#qr-shaded-region]:hidden"
                />

                {/* Torch button overlay (always accessible in viewfinder) */}
                {!cameraError && (
                  <button
                    id="btn-qr-viewfinder-torch"
                    type="button"
                    onClick={toggleTorch}
                    className={`absolute bottom-3 right-3 px-3 py-2 rounded-full backdrop-blur-md transition flex items-center gap-1.5 text-xs font-bold shadow-lg border z-10 ${
                      isTorchOn
                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                        : 'bg-slate-900/80 text-white border-white/20 hover:bg-slate-800'
                    }`}
                    title={isTorchOn ? 'Turn Off Torch' : 'Turn On Torch'}
                  >
                    <Flashlight className="w-4 h-4" />
                    <span>{isTorchOn ? 'Torch On' : 'Torch'}</span>
                  </button>
                )}

                {torchNotice && (
                  <div className="absolute top-3 left-3 right-3 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-amber-500/40 text-[11px] font-semibold text-amber-300 text-center z-20">
                    {torchNotice}
                  </div>
                )}

                {/* Camera error / instructions message */}
                {cameraError && (
                  <div className="absolute inset-4 rounded-2xl bg-slate-900/90 backdrop-blur-md p-4 text-center flex flex-col items-center justify-center space-y-2 z-10 text-white">
                    <AlertCircle className="w-8 h-8 text-amber-400" />
                    <p className="text-xs text-slate-200">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => handleScanWithCapacitorCamera(CameraSource.Camera)}
                      className="px-4 py-2 mt-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                    >
                      <CameraIcon className="w-3.5 h-3.5" />
                      Take Photo with Camera
                    </button>
                  </div>
                )}

                {isProcessing && (
                  <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center space-y-2 z-20 text-white">
                    <Loader2 className="w-8 h-8 text-teal-400 animate-spin" />
                    <span className="text-xs font-semibold">Reading QR Code...</span>
                  </div>
                )}
              </div>

              {/* ACTION BUTTONS: @capacitor/camera CAPTURE OR GALLERY PICKER */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleScanWithCapacitorCamera(CameraSource.Camera)}
                  disabled={isProcessing}
                  className="flex items-center justify-center gap-2 p-3 rounded-2xl bg-teal-600 hover:bg-teal-500 active:scale-[0.98] text-white text-xs font-bold shadow-sm shadow-teal-600/20 transition border border-teal-500/50"
                >
                  <CameraIcon className="w-4 h-4 shrink-0" />
                  <span>Snap Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleScanWithCapacitorCamera(CameraSource.Photos)}
                  disabled={isProcessing}
                  className="flex items-center justify-center gap-2 p-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold transition border border-slate-200 dark:border-slate-700 active:scale-[0.98]"
                >
                  <ImageIcon className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
                  <span>From Gallery</span>
                </button>
              </div>

              <div className="text-center text-[11px] text-slate-400 dark:text-slate-500 px-2">
                Scan printed receipts, customer menus, hosted hubs, or inventory item barcodes.
              </div>
            </>
          ) : (
            /* SCANNED RESULT VIEW */
            <div className="space-y-4 animate-fadeIn">
              <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60">
                <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                  {scanResult.type === 'receipt' && <ReceiptIcon className="w-5 h-5" />}
                  {scanResult.type === 'customer_page' && <QrCode className="w-5 h-5" />}
                  {scanResult.type === 'inventory_item' && <Boxes className="w-5 h-5" />}
                  {scanResult.type === 'wifi' && <Wifi className="w-5 h-5" />}
                  {scanResult.type === 'contact' && <Mail className="w-5 h-5" />}
                  {(scanResult.type === 'url' || scanResult.type === 'text') && (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    {scanResult.type.replace('_', ' ')}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {scanResult.title}
                  </h4>
                  {scanResult.subtitle && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {scanResult.subtitle}
                    </p>
                  )}
                </div>
              </div>

              {/* DETAILS CARD */}
              {scanResult.receipt && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Receipt No:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {scanResult.receipt.receiptNumber}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Customer:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {scanResult.receipt.customerName || 'Walk-in'}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Total Amount:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      {scanResult.receipt.currency || 'UGX'}{' '}
                      {scanResult.receipt.total?.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Date:</span>
                    <span>
                      {new Date(scanResult.receipt.createdAt || Date.now()).toLocaleDateString()}
                    </span>
                  </div>

                  {onOpenReceipt && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenReceipt(scanResult.receipt!);
                      }}
                      className="w-full mt-3 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Open & View Receipt</span>
                    </button>
                  )}
                </div>
              )}



              {scanResult.product && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Product:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {scanResult.product.name}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Available Stock:</span>
                    <span
                      className={`font-bold ${
                        shouldTriggerLowStockAlert(scanResult.product)
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {scanResult.product.quantity} units
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Price:</span>
                    <span className="font-bold text-slate-900 dark:text-white font-mono">
                      {(scanResult.product.sellingPrice ?? (scanResult.product as any).unitPrice ?? 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-3">
                    {onOpenInventoryProduct && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenInventoryProduct(scanResult.product!);
                        }}
                        className="py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <Boxes className="w-3.5 h-3.5" />
                        <span>View in Stock</span>
                      </button>
                    )}

                    {onCreateReceiptWithItem && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onCreateReceiptWithItem({
                            name: scanResult.product!.name,
                            unitPrice: scanResult.product.sellingPrice || (scanResult.product as any).unitPrice || 0,
                            quantity: 1,
                          });
                        }}
                        className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add to Receipt</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {scanResult.wifiData && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-2.5 text-xs">
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                    <span>Network (SSID):</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {scanResult.wifiData.ssid}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                    <span>Password:</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      {scanResult.wifiData.password || 'None (Open Network)'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                    <span>Security:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {scanResult.wifiData.security}
                    </span>
                  </div>
                  {scanResult.wifiData.password && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(scanResult.wifiData!.password || '');
                          setCopiedField('wifi');
                          setTimeout(() => setCopiedField(null), 2000);
                        } catch {}
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {copiedField === 'wifi' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedField === 'wifi' ? 'Password Copied' : 'Copy Wi-Fi Password'}</span>
                    </button>
                  )}
                </div>
              )}

              {scanResult.contactData && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Name:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {scanResult.contactData.name}
                    </span>
                  </div>
                  {scanResult.contactData.email && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400 gap-2">
                      <span>Email:</span>
                      <a
                        href={`mailto:${scanResult.contactData.email}`}
                        className="font-semibold text-indigo-600 dark:text-indigo-400 underline truncate"
                      >
                        {scanResult.contactData.email}
                      </a>
                    </div>
                  )}
                  {scanResult.contactData.phone && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Phone:</span>
                      <a
                        href={`tel:${scanResult.contactData.phone}`}
                        className="font-semibold text-emerald-600 dark:text-emerald-400 underline flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{scanResult.contactData.phone}</span>
                      </a>
                    </div>
                  )}
                  {scanResult.contactData.whatsapp && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>WhatsApp:</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {scanResult.contactData.whatsapp}
                      </span>
                    </div>
                  )}
                  {scanResult.contactData.address && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400 gap-2">
                      <span>Address:</span>
                      <span className="font-semibold text-slate-900 dark:text-white text-right">
                        {scanResult.contactData.address}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {(scanResult.type === 'url' || scanResult.type === 'text' || (scanResult.url && !scanResult.receipt)) && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-3 text-xs">
                  <div className="text-slate-600 dark:text-slate-400 break-all font-mono text-[11px] bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/60">
                    {scanResult.url || scanResult.rawText}
                  </div>
                  <div className={`grid gap-2 ${scanResult.url ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {scanResult.url && (
                      <a
                        href={scanResult.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onClose()}
                        className="py-2.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-500 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Link</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(scanResult.url || scanResult.rawText);
                          setCopiedField('raw');
                          setTimeout(() => setCopiedField(null), 2000);
                        } catch {}
                      }}
                      className="py-2.5 px-3 rounded-xl bg-slate-200/80 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {copiedField === 'raw' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedField === 'raw' ? 'Copied' : scanResult.url ? 'Copy Link' : 'Copy Text'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* RESET SCAN BUTTON */}
              <button
                type="button"
                onClick={handleResetScan}
                className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Scan Another Code</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
