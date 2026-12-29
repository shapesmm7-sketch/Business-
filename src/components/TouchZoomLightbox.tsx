import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Share2,
  ChevronLeft,
  ChevronRight,
  Camera,
  Tag,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';

export interface LightboxImageItem {
  url: string;
  title: string;
  description?: string;
  category?: string;
  badge?: string;
  photoIndex?: number;
  totalPhotos?: number;
}

interface TouchZoomLightboxProps {
  image: LightboxImageItem;
  onClose: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onShare?: () => void;
  isCopied?: boolean;
}

export const TouchZoomLightbox: React.FC<TouchZoomLightboxProps> = ({
  image,
  onClose,
  onNext,
  onPrev,
  onShare,
  isCopied,
}) => {
  const [scale, setScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isTallDocument, setIsTallDocument] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef<number>(scale);
  const isTallDocumentRef = useRef<boolean>(false);
  const panRef = useRef<{ x: number; y: number }>(pan);
  const pinchDistStartRef = useRef<number | null>(null);
  const pinchScaleStartRef = useRef<number>(1);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef<boolean>(false);
  const lastTapTimeRef = useRef<number>(0);

  // Keep refs in sync
  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  const updateScale = (newScale: number) => {
    scaleRef.current = newScale;
    setScale(newScale);
  };

  const updatePan = (newPan: { x: number; y: number }) => {
    panRef.current = newPan;
    setPan(newPan);
  };

  // Reset zoom on image change
  useEffect(() => {
    updateScale(1);
    updatePan({ x: 0, y: 0 });
    isDraggingRef.current = false;
    setIsDragging(false);
    isTallDocumentRef.current = false;
    setIsTallDocument(false);
  }, [image.url]);

  // Keyboard navigation & Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && onNext) {
        onNext();
      } else if (e.key === 'ArrowLeft' && onPrev) {
        onPrev();
      } else if (e.key === '+' || e.key === '=') {
        updateScale(Math.min(5, scaleRef.current + 0.5));
      } else if (e.key === '-' || e.key === '_') {
        const next = Math.max(1, scaleRef.current - 0.5);
        updateScale(next);
        if (next === 1) updatePan({ x: 0, y: 0 });
      } else if (e.key === '0' || e.key === 'r' || e.key === 'R') {
        updateScale(1);
        updatePan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onNext, onPrev]);

  // Native non-passive touch listeners to handle 2-finger pinch & single-finger pan reliably
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        // Prevent default pinch zoom of browser webpage
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        pinchDistStartRef.current = dist;
        pinchScaleStartRef.current = scaleRef.current;
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapTimeRef.current < 300) {
          e.preventDefault();
          if (scaleRef.current > 1.2) {
            updateScale(1);
            updatePan({ x: 0, y: 0 });
          } else {
            updateScale(2.5);
            updatePan({ x: 0, y: 0 });
          }
        }
        lastTapTimeRef.current = now;

        if (scaleRef.current > 1) {
          isDraggingRef.current = true;
          setIsDragging(true);
          panStartRef.current = {
            x: e.touches[0].clientX - panRef.current.x,
            y: e.touches[0].clientY - panRef.current.y,
          };
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchDistStartRef.current !== null && pinchDistStartRef.current > 0) {
        e.preventDefault(); // Stop mobile browser viewport zoom
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const currentDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        const factor = currentDist / pinchDistStartRef.current;
        const newScale = Math.min(Math.max(1, pinchScaleStartRef.current * factor), 5);
        updateScale(newScale);
        if (newScale === 1) {
          updatePan({ x: 0, y: 0 });
        }
      } else if (e.touches.length === 1 && isDraggingRef.current && scaleRef.current > 1) {
        e.preventDefault();
        const newX = e.touches[0].clientX - panStartRef.current.x;
        const newY = e.touches[0].clientY - panStartRef.current.y;
        updatePan({ x: newX, y: newY });
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchDistStartRef.current = null;
      }
      if (e.touches.length === 0) {
        isDraggingRef.current = false;
        setIsDragging(false);
        if (scaleRef.current <= 1.05) {
          updateScale(1);
          updatePan({ x: 0, y: 0 });
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (isTallDocumentRef.current && scaleRef.current <= 1.01 && !e.ctrlKey) {
        return;
      }
      e.preventDefault();
      const delta = -e.deltaY * 0.003;
      const newScale = Math.min(Math.max(1, scaleRef.current + delta), 5);
      updateScale(newScale);
      if (newScale === 1) {
        updatePan({ x: 0, y: 0 });
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: false });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: false });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: false });
    el.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
      el.removeEventListener('wheel', handleWheel);
    };
  }, [image.url]);

  // Mouse drag handlers for desktop
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (scale > 1) {
      isDraggingRef.current = true;
      setIsDragging(true);
      panStartRef.current = {
        x: e.clientX - pan.x,
        y: e.clientY - pan.y,
      };
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDraggingRef.current && scale > 1) {
      updatePan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y,
      });
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    setIsDragging(false);
  };

  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateScale(Math.min(5, Math.round((scaleRef.current + 0.5) * 100) / 100));
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = Math.max(1, Math.round((scaleRef.current - 0.5) * 100) / 100);
    updateScale(next);
    if (next <= 1.01) updatePan({ x: 0, y: 0 });
  };

  const handleResetZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateScale(1);
    updatePan({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isTallDocumentRef.current && scaleRef.current <= 1.01 && !e.ctrlKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    const next = Math.min(5, Math.max(1, Math.round((scaleRef.current + delta) * 100) / 100));
    updateScale(next);
    if (next <= 1.01) updatePan({ x: 0, y: 0 });
  };

  const hasMultiplePhotos = image.photoIndex !== undefined && image.totalPhotos !== undefined && image.totalPhotos > 1;

  return (
    <div
      className="fixed inset-0 z-[10060] bg-black/95 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 select-none overflow-hidden touch-none animate-fade-in"
      onClick={onClose}
    >
      {/* Top Header Controls Bar */}
      <div className="fixed top-3 left-3 right-3 sm:top-5 sm:left-6 sm:right-6 z-[10070] flex items-center justify-between gap-2 pointer-events-none">
        {hasMultiplePhotos ? (
          <span className="pointer-events-auto px-3 py-1.5 rounded-full bg-black/60 border border-white/20 text-white text-xs font-bold backdrop-blur-xs flex items-center gap-1.5 shadow-lg shrink-0">
            <Camera className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {image.photoIndex! + 1} of {image.totalPhotos}
            </span>
          </span>
        ) : (
          <div />
        )}

        {/* Action Buttons: Zoom, Share & Close */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1 px-1.5 py-1 rounded-full bg-black/65 border border-white/20 backdrop-blur-xs shadow-xl">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={scale <= 1.01}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full hover:bg-white/15 text-white flex items-center justify-center transition disabled:opacity-35 cursor-pointer"
              title="Zoom out (-)"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="px-1.5 text-[11px] font-bold text-white/90 tabular-nums hover:text-emerald-300 transition cursor-pointer"
              title="Reset zoom (0)"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={scale >= 5}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full hover:bg-white/15 text-white flex items-center justify-center transition disabled:opacity-35 cursor-pointer"
              title="Zoom in (+)"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            {scale > 1.05 && (
              <button
                type="button"
                onClick={handleResetZoom}
                className="w-7 h-7 rounded-full hover:bg-white/15 text-emerald-300 flex items-center justify-center transition cursor-pointer"
                title="Reset zoom"
                aria-label="Reset zoom"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {onShare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onShare();
              }}
              className="px-3 py-2 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center gap-1.5 border border-white/20 transition shadow-xl text-xs font-semibold active:scale-95 cursor-pointer"
              title="Share or copy photo link"
            >
              <Share2 className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">{isCopied ? 'Copied!' : 'Share'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center border border-white/20 transition shadow-xl active:scale-90 cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Previous Arrow for Multi-photo navigation */}
      {hasMultiplePhotos && onPrev && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPrev();
          }}
          className="fixed left-2 sm:left-6 top-1/2 -translate-y-1/2 z-[10070] w-11 h-11 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center border border-white/20 transition shadow-2xl active:scale-90 cursor-pointer"
          title="Previous photo (←)"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {/* Next Arrow for Multi-photo navigation */}
      {hasMultiplePhotos && onNext && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          className="fixed right-2 sm:right-6 top-1/2 -translate-y-1/2 z-[10070] w-11 h-11 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center border border-white/20 transition shadow-2xl active:scale-90 cursor-pointer"
          title="Next photo (→)"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}

      {/* Main Interactive Zoomable Container */}
      <div
        className="w-full h-full max-w-6xl text-center relative flex flex-col items-center justify-center my-auto px-1 sm:px-2 pt-12 pb-2 z-[10065]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          ref={containerRef}
          className={`w-full flex-1 min-h-0 max-h-[82vh] rounded-2xl bg-black select-none relative ${
            isTallDocument && scale <= 1.01
              ? 'overflow-y-auto overflow-x-hidden touch-pan-y flex items-start justify-center p-2 sm:p-3'
              : 'overflow-hidden flex items-center justify-center touch-none cursor-grab active:cursor-grabbing'
          }`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
        >
          <img
            src={image.url}
            alt={image.title}
            onLoad={(e) => {
              const el = e.currentTarget;
              const tall = el.naturalWidth > 0 && el.naturalHeight > el.naturalWidth * 2.1;
              isTallDocumentRef.current = tall;
              setIsTallDocument(tall);
            }}
            className={
              isTallDocument && scale <= 1.01
                ? 'w-full max-w-2xl h-auto rounded-lg pointer-events-auto select-none'
                : 'max-h-[80vh] w-full max-w-full object-contain pointer-events-auto select-none'
            }
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
              transformOrigin: 'center center',
              transition: isDragging ? 'none' : 'transform 0.12s ease-out',
            }}
            referrerPolicy="no-referrer"
            draggable={false}
          />
        </div>

        {/* Bottom Captions */}
        <div className="mt-2 sm:mt-3 px-3 text-center max-w-xl mx-auto space-y-1">
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {image.badge && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 text-xs font-bold border border-emerald-500/40">
                <Tag className="w-3 h-3" />
                <span>{image.badge}</span>
              </span>
            )}
            {image.category && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800/80 text-emerald-400 text-xs font-semibold border border-slate-700">
                <span>{image.category}</span>
              </span>
            )}
          </div>

          {image.title && (
            <h4 className="text-white font-extrabold text-base sm:text-lg drop-shadow-md leading-tight">
              {image.title}
            </h4>
          )}

          {image.description && (
            <div className="p-3 rounded-2xl bg-slate-900/90 text-slate-100 text-xs sm:text-sm leading-relaxed text-center max-w-lg mx-auto border border-white/15 shadow-xl backdrop-blur-md">
              {image.description}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
