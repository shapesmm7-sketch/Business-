import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Camera,
  QrCode,
  Scan,
  Volume2,
  VolumeX,
  AlertCircle,
  CheckCircle2,
  Package,
  Plus,
  Minus,
  RefreshCw,
  Flashlight,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { InventoryProduct, InventoryProductVariant, ProductUnitConfig } from '../types';
import { StorageService } from '../services/storage';
import { formatCurrency } from '../utils/currencies';
import { detectTorchAvailability, setScannerTorch } from '../utils/torchService';
import { useUsbBarcodeScanner } from '../hooks/useUsbBarcodeScanner';
import {
  findProductAndUnitByBarcode,
  formatInventoryStockLabel,
  formatQtyNumber,
  getCostPerBaseUnit,
  getDefaultSellingUnit,
  getProductBaseUnit,
  getUnitSellingPrice,
  isMultiUnitProduct,
  normalizeProductUnits,
  roundCurrency,
  roundStockQty,
  toBaseUnits,
} from '../utils/unitConversion';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  currency: string;
  onClose: () => void;
  onScanResult: (productOrCode: {
    scannedCode: string;
    matchedProduct?: InventoryProduct;
    matchedVariant?: InventoryProductVariant;
    matchedUnit?: ProductUnitConfig;
  }) => void;
  instantScan?: boolean;
  stockMode?: boolean;
  codeOnlyMode?: boolean;
  onAddToStock?: (product: InventoryProduct, qtyToAdd: number, unit?: ProductUnitConfig) => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  currency,
  onClose,
  onScanResult,
  instantScan = false,
  stockMode = false,
  codeOnlyMode = false,
  onAddToStock,
}) => {
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scannedCode, setScannedCode] = useState<string>('');
  const [matchedProduct, setMatchedProduct] = useState<InventoryProduct | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [addStockQty, setAddStockQty] = useState<number>(1);
  const [manualCode, setManualCode] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isTorchOn, setIsTorchOn] = useState<boolean>(false);
  const [torchNotice, setTorchNotice] = useState<string | null>(null);
  const [showLightWarning, setShowLightWarning] = useState<boolean>(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const hasScannedRef = useRef<boolean>(false);
  const scanBufferRef = useRef<{ code: string; count: number; lastTime: number }>({ code: '', count: 0, lastTime: 0 });
  const scannerStartTimeRef = useRef<number>(0);
  const warningIntervalRef = useRef<number | null>(null);
  
  const containerId = 'barcode-scanner-viewport';

  // Play audio beep when barcode is successfully scanned
  const playBeep = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // 880Hz pitch
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
    } catch {
      // ignore audio context failures
    }
  };

  const processBarcodeResult = (cleanCode: string) => {
    if (!cleanCode || hasScannedRef.current) return;
    hasScannedRef.current = true;
    setShowLightWarning(false);

    if (scannerRef.current) {
      try {
        scannerRef.current.pause(true);
      } catch {
        // ignore pause error
      }
    }

    setScannedCode(cleanCode);
    playBeep();

    if (codeOnlyMode) {
      onScanResult({ scannedCode: cleanCode, matchedProduct: undefined, matchedUnit: undefined });
      stopScanner();
      onClose();
      return;
    }

    // Look up in inventory across product barcodes, unit-specific barcodes, or SKU/itemId
    const products = StorageService.getInventoryProducts();
    const found = findProductAndUnitByBarcode(products, cleanCode);
    const match = found?.product || null;
    const matchedVariant = found?.matchedVariant;
    const matchedUnit = found?.matchedUnit;

    const resolvedUnit = match
      ? matchedUnit ||
        (stockMode
          ? normalizeProductUnits(match).unitConfigs.find((u) => u.isPurchaseDefault) || getDefaultSellingUnit(match)
          : getDefaultSellingUnit(match))
      : undefined;

    if (stockMode && !match && instantScan) {
      onScanResult({ scannedCode: cleanCode, matchedProduct: undefined, matchedUnit: undefined });
      stopScanner();
      return;
    }

    if (instantScan && !stockMode) {
      onScanResult({
        scannedCode: cleanCode,
        matchedProduct: match || undefined,
        matchedVariant,
        matchedUnit: resolvedUnit,
      });
      stopScanner();
      return;
    }

    if (match) {
      setMatchedProduct(match);
      setSelectedUnitId(resolvedUnit?.id || '');
      setAddStockQty(1);
    } else {
      setMatchedProduct(null);
      setSelectedUnitId('');
    }
  };

  useUsbBarcodeScanner({
    enabled: isOpen && !scannedCode,
    onScan: (code) => {
      processBarcodeResult(code);
    },
  });

  const handleBarcodeFound = (code: string) => {
    if (!code || hasScannedRef.current) return;

    const now = Date.now();
    const cleanCode = code.trim();

    // Verify scan by requiring the same code to be read 2 consecutive times within a short window
    // This dramatically reduces false positives from noise in low light
    if (now - scanBufferRef.current.lastTime > 1000) {
      scanBufferRef.current = { code: cleanCode, count: 1, lastTime: now };
      return;
    } else {
      if (scanBufferRef.current.code === cleanCode) {
        scanBufferRef.current.count++;
        scanBufferRef.current.lastTime = now;
      } else {
        scanBufferRef.current = { code: cleanCode, count: 1, lastTime: now };
        return;
      }
    }

    if (scanBufferRef.current.count < 2) {
      return; // Need one more matching frame to confirm
    }

    processBarcodeResult(cleanCode);
  };

  // Start Scanner
  const startScanner = async () => {
    setCameraError(null);
    hasScannedRef.current = false;
    scanBufferRef.current = { code: '', count: 0, lastTime: 0 };
    setShowLightWarning(false);
    
    try {
      if (scannerRef.current) {
        try {
          await scannerRef.current.stop();
        } catch {
          // ignore stop error
        }
      }

      const html5QrCode = new Html5Qrcode(containerId, {
        verbose: false,
      });

      scannerRef.current = html5QrCode;

      await html5QrCode.start(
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
          handleBarcodeFound(decodedText);
        },
        () => {
          // ignore frame decode errors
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
        // Ignore if continuous autofocus constraint is unsupported
      }

      setIsScanning(true);
      scannerStartTimeRef.current = Date.now();
      
      // Start a checker to see if we've been scanning for > 5 seconds without success
      if (warningIntervalRef.current) {
        window.clearInterval(warningIntervalRef.current);
      }
      warningIntervalRef.current = window.setInterval(() => {
        if (!hasScannedRef.current && Date.now() - scannerStartTimeRef.current > 5000) {
          setShowLightWarning(true);
        }
      }, 1000);

      // Probe flashlight/torch availability on track start
      try {
        await detectTorchAvailability(html5QrCode, containerId);
      } catch {
        // ignore
      }
    } catch (err: unknown) {
      console.warn('Camera barcode scanner error:', err);
      setIsScanning(false);
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not access device camera. Please check camera permissions or enter barcode manually.';
      setCameraError(msg);
    }
  };

  const stopScanner = async () => {
    if (warningIntervalRef.current) {
      window.clearInterval(warningIntervalRef.current);
      warningIntervalRef.current = null;
    }
    if (isTorchOn) {
      await setScannerTorch(false, scannerRef.current, containerId);
      setIsTorchOn(false);
    }
    if (scannerRef.current && scannerRef.current.isScanning) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore
      }
    }
    setIsScanning(false);
  };

  useEffect(() => {
    if (isOpen) {
      setScannedCode('');
      setMatchedProduct(null);
      setSelectedUnitId('');
      setAddStockQty(1);
      setManualCode('');
      setCameraError(null);
      // Give DOM time to mount viewport container
      const timer = setTimeout(() => {
        startScanner();
      }, 150);
      return () => {
        clearTimeout(timer);
        stopScanner();
      };
    } else {
      stopScanner();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const settings = StorageService.getSettings();
  const matchedUnits = matchedProduct ? normalizeProductUnits(matchedProduct).unitConfigs : [];
  const activeUnit: ProductUnitConfig | undefined = matchedProduct
    ? matchedUnits.find((u) => u.id === selectedUnitId) ||
      (stockMode
        ? matchedUnits.find((u) => u.isPurchaseDefault) || getDefaultSellingUnit(matchedProduct)
        : getDefaultSellingUnit(matchedProduct))
    : undefined;
  const activeUnitPrice =
    matchedProduct && activeUnit
      ? getUnitSellingPrice(matchedProduct, activeUnit)
      : matchedProduct?.sellingPrice || 0;
  const baseUnitLabel = matchedProduct ? getProductBaseUnit(matchedProduct) : 'pcs';
  const baseQtyToAdd = activeUnit
    ? toBaseUnits(addStockQty, activeUnit.conversionToBase)
    : roundStockQty(addStockQty);

  const toggleTorch = async () => {
    const nextState = !isTorchOn;
    const res = await setScannerTorch(nextState, scannerRef.current, containerId);
    if (res.success) {
      setIsTorchOn(nextState);
      setTorchNotice(null);
    } else {
      setTorchNotice(res.error || 'Torch is unavailable on this camera.');
      setTimeout(() => {
        setTorchNotice((prev) => (prev === (res.error || 'Torch is unavailable on this camera.') ? null : prev));
      }, 3000);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    processBarcodeResult(manualCode.trim());
  };

  const handleConfirmAdd = () => {
    if (!scannedCode) return;
    onScanResult({
      scannedCode,
      matchedProduct: matchedProduct || undefined,
      matchedUnit: activeUnit,
    });
    stopScanner();
    onClose();
  };

  const handleConfirmAddToStock = () => {
    if (!matchedProduct || addStockQty <= 0) return;
    if (onAddToStock) {
      onAddToStock(matchedProduct, addStockQty, activeUnit);
    } else if (activeUnit) {
      const unitCost =
        activeUnit.purchasePrice ??
        roundCurrency(getCostPerBaseUnit(matchedProduct) * activeUnit.conversionToBase);
      StorageService.recordStockPurchase({
        productId: matchedProduct.id,
        unitId: activeUnit.id,
        unitName: activeUnit.unitName,
        conversionToBase: activeUnit.conversionToBase,
        quantityInUnit: addStockQty,
        unitCost,
        notes: `Scanned barcode #${scannedCode}`,
      });
    } else {
      StorageService.adjustInventoryProductStock(matchedProduct.id, addStockQty);
    }
    stopScanner();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn"
      onClick={() => {
        stopScanner();
        onClose();
      }}
    >
      <div
        className="bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl border border-slate-800 flex flex-col overflow-hidden text-white animate-scaleUp max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Scan className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight flex items-center gap-2">
                Barcode / QR Scanner
              </h2>
              <p className="text-xs text-slate-400">
                Camera, USB scanner, or manual code for any product unit
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Audio Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title={soundEnabled ? 'Mute Beep Sound' : 'Enable Beep Sound'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            </button>

            {/* Torch Toggle (always visible for low-light scanning) */}
            <button
              id="btn-barcode-scanner-torch"
              type="button"
              onClick={toggleTorch}
              className={`px-2.5 py-2 rounded-xl transition flex items-center gap-1 text-xs font-bold border ${
                isTorchOn
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title={isTorchOn ? 'Turn Off Torch' : 'Turn On Torch'}
            >
              <Flashlight className="w-4 h-4" />
              <span>{isTorchOn ? 'On' : 'Torch'}</span>
            </button>

            <button
              id="btn-close-barcode-scanner"
              type="button"
              onClick={() => {
                stopScanner();
                onClose();
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* SCANNER CAMERA VIEWPORT AREA */}
        <div className="relative bg-black min-h-[260px] sm:min-h-[290px] flex items-center justify-center overflow-hidden">
          {/* HTML5 QRCODE CONTAINER */}
          <div
            id={containerId}
            className="w-full h-full min-h-[260px] max-h-[320px] object-cover [&_video]:w-full [&_video]:h-full [&_video]:object-cover [&_#qr-shaded-region]:hidden"
          />

          {/* Scanning Frame Overlay & Low Light Notice */}
          {isScanning && !cameraError && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
              {/* Low Light Warning */}
              {showLightWarning && !scannedCode && (
                <div className="mt-6 px-4 py-2 rounded-xl bg-amber-950/80 border border-amber-500/50 backdrop-blur-md animate-fadeIn max-w-[280px] text-center">
                  <p className="text-[11px] font-bold text-amber-300">Having trouble scanning?</p>
                  <p className="text-[10px] text-amber-200/80 mt-0.5 leading-tight">
                    Make sure there is enough light and the camera is steady. Tap the Torch button to turn on your phone&apos;s flashlight.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Floating Torch Toggle Overlay inside Viewfinder */}
          {!cameraError && (
            <button
              id="btn-barcode-viewfinder-torch"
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

          {/* Camera Error Fallback */}
          {cameraError && (
            <div className="absolute inset-0 bg-slate-950/90 p-6 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-xs">
                <p className="text-sm font-bold text-slate-200">Camera Access Issue</p>
                <p className="text-xs text-slate-400">{cameraError}</p>
              </div>
              <button
                type="button"
                onClick={startScanner}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-400 flex items-center gap-1.5 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Camera</span>
              </button>
            </div>
          )}
        </div>

        {/* MANUAL INPUT FALLBACK / SCANNED RESULT CARD */}
        <div className="p-4 space-y-3 bg-slate-900 border-t border-slate-800">
          {/* SCANNED CODE MATCH BANNER */}
          {scannedCode ? (
            <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 space-y-2.5 animate-fadeIn">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-emerald-400">
                      Scanned Barcode
                    </span>
                    <div className="text-sm font-mono font-extrabold text-white">
                      #{scannedCode}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setScannedCode('');
                    setMatchedProduct(null);
                    setSelectedUnitId('');
                    hasScannedRef.current = false;
                    if (scannerRef.current) {
                      try {
                        scannerRef.current.resume();
                      } catch {
                        // ignore resume error
                      }
                    }
                  }}
                  className="text-xs text-slate-400 hover:text-white underline"
                >
                  Scan another
                </button>
              </div>

              {/* Matched Product Preview Card */}
              {matchedProduct ? (
                stockMode ? (
                  <div className="p-3.5 rounded-xl bg-slate-900/95 border border-emerald-500/40 space-y-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                        {matchedProduct.image ? (
                          <img
                            src={matchedProduct.image}
                            alt={matchedProduct.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-emerald-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Already exists in stock
                        </div>
                        <div className="text-xs font-extrabold text-white truncate">
                          {matchedProduct.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs">
                          <span className="font-mono font-bold text-emerald-400">
                            {formatCurrency(activeUnitPrice, currency)} / {activeUnit?.unitName || baseUnitLabel}
                          </span>
                          <span className="text-slate-500">•</span>
                          <span className="font-bold text-sky-300">
                            {formatInventoryStockLabel(matchedProduct, settings.stockDisplayMode)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isMultiUnitProduct(matchedProduct) && matchedUnits.length > 1 && (
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Restocking Unit
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {matchedUnits.map((u) => {
                            const selected = activeUnit?.id === u.id;
                            return (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => setSelectedUnitId(u.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  selected
                                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                                }`}
                              >
                                {u.unitName}
                                {u.conversionToBase > 1 ? ` (${formatQtyNumber(u.conversionToBase)} ${baseUnitLabel})` : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Add Quantity ({activeUnit?.unitName || baseUnitLabel})
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAddStockQty((q) => Math.max(0.25, roundStockQty(q - 1)))}
                          className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          id="input-add-stock-qty"
                          type="number"
                          min={0.01}
                          step="any"
                          value={addStockQty}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setAddStockQty(Number.isFinite(val) && val > 0 ? val : 1);
                          }}
                          className="w-20 text-center h-10 rounded-xl bg-slate-800 border border-slate-700 font-mono font-extrabold text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setAddStockQty((q) => roundStockQty(q + 1))}
                          className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold flex items-center justify-center cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          id="btn-confirm-add-existing-stock"
                          type="button"
                          onClick={handleConfirmAddToStock}
                          className="flex-1 h-10 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-md transition active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            Add +{formatQtyNumber(addStockQty)} {activeUnit?.unitName || baseUnitLabel}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-800">
                      <span className="text-[11px] text-slate-400">
                        +{formatQtyNumber(baseQtyToAdd)} {baseUnitLabel} → New stock{' '}
                        <span className="font-bold text-emerald-300">
                          {formatQtyNumber(roundStockQty((matchedProduct.quantity || 0) + baseQtyToAdd))} {baseUnitLabel}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleConfirmAdd}
                        className="text-[11px] font-bold text-sky-400 hover:text-sky-300 underline cursor-pointer"
                      >
                        Edit details
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-emerald-500/30 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                          {matchedProduct.image ? (
                            <img
                              src={matchedProduct.image}
                              alt={matchedProduct.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-emerald-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {matchedProduct.name}
                          </div>
                          <div className="text-xs font-mono font-extrabold text-emerald-400">
                            {formatCurrency(activeUnitPrice, currency)} / {activeUnit?.unitName || baseUnitLabel}
                            <span className="text-[10px] text-slate-400 font-sans ml-1.5 font-normal">
                              ({formatInventoryStockLabel(matchedProduct, settings.stockDisplayMode)})
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        id="btn-confirm-add-scanned-product"
                        type="button"
                        onClick={handleConfirmAdd}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-md transition active:scale-95 flex items-center gap-1 shrink-0"
                      >
                        <span>Add {activeUnit?.unitName || 'Item'}</span>
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {isMultiUnitProduct(matchedProduct) && matchedUnits.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800">
                        <span className="text-[10px] font-bold text-slate-400 mr-1">Unit:</span>
                        {matchedUnits.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setSelectedUnitId(u.id)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                              activeUnit?.id === u.id
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                            }`}
                          >
                            {u.unitName} • {formatCurrency(getUnitSellingPrice(matchedProduct, u), currency)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              ) : (
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-300 space-y-0.5">
                    <span className="font-bold text-slate-200">Product not in stock inventory yet</span>
                    <p className="text-[11px] text-slate-400">
                      {stockMode
                        ? `Use barcode #${scannedCode} to add this new product to stock.`
                        : `You can add barcode #${scannedCode} directly as item name.`}
                    </p>
                  </div>
                  <button
                    id="btn-confirm-add-unmatched-code"
                    type="button"
                    onClick={handleConfirmAdd}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition active:scale-95 shrink-0 cursor-pointer"
                  >
                    {stockMode ? 'New Product' : `Add #${scannedCode}`}
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* MANUAL BARCODE INPUT FORM */
            <form onSubmit={handleManualSubmit} className="space-y-2">
              <label className="block text-xs font-semibold text-slate-300">
                Or type barcode / item ID manually:
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="input-manual-barcode"
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Enter barcode e.g. 60012345678"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-mono text-white placeholder:text-slate-500 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
                <button
                  id="btn-submit-manual-barcode"
                  type="submit"
                  disabled={!manualCode.trim()}
                  className={`px-4 py-2 min-h-[40px] rounded-xl disabled:opacity-60 font-bold text-xs border transition flex items-center gap-1 shrink-0 cursor-pointer ${
                    stockMode || instantScan
                      ? 'bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white border-emerald-500/40 disabled:border-slate-700'
                      : 'bg-slate-800 hover:bg-slate-700 text-emerald-400 border-slate-700'
                  }`}
                >
                  <span>{stockMode || instantScan ? 'Add' : 'Search'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
