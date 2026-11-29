import { useEffect, useRef } from 'react';

interface UseUsbBarcodeScannerOptions {
  enabled?: boolean;
  minLength?: number;
  maxGapMs?: number;
  onScan: (barcode: string) => void;
}

/**
 * Listens for rapid keyboard-wedge input from USB/Bluetooth HID barcode scanners.
 * Ignores normal human typing inside <input>, <textarea>, or <select> fields unless
 * the element explicitly has `data-usb-scanner-target="true"`.
 */
export function useUsbBarcodeScanner({
  enabled = true,
  minLength = 4,
  maxGapMs = 85,
  onScan,
}: UseUsbBarcodeScannerOptions) {
  const bufferRef = useRef('');
  const lastTimeRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      if (isEditable && target?.dataset?.usbScannerTarget !== 'true') {
        bufferRef.current = '';
        return;
      }

      const now = Date.now();
      if (now - lastTimeRef.current > maxGapMs) {
        bufferRef.current = '';
      }
      lastTimeRef.current = now;

      if (e.key === 'Enter') {
        const scanned = bufferRef.current.trim();
        bufferRef.current = '';
        if (scanned.length >= minLength) {
          e.preventDefault();
          onScanRef.current(scanned);
        }
        return;
      }

      if (e.key.length === 1 && /^[\w\-./+]+$/.test(e.key)) {
        bufferRef.current += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled, minLength, maxGapMs]);
}
