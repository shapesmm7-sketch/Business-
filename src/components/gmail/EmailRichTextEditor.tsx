import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  PaintBucket,
  Palette,
  Pilcrow,
  RemoveFormatting,
  Underline,
} from 'lucide-react';
import {
  isDarkHexColor,
  plainOrRichToEditorHtml,
  richTextToPlainText,
  sanitizeEmailRichHtml,
} from '../../services/gmailMarketingService';

interface EmailRichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  className?: string;
  backgroundColor?: string;
  onBackgroundColorChange?: (color: string) => void;
  greetingPrefix?: string;
}

const TEXT_COLORS = [
  { label: 'Default Dark', value: '#1e293b' },
  { label: 'Black', value: '#0f172a' },
  { label: 'Crimson Rose', value: '#e11d48' },
  { label: 'Forest Green', value: '#0e6a33' },
  { label: 'Royal Blue', value: '#1d4ed8' },
  { label: 'Warm Amber', value: '#b45309' },
  { label: 'Deep Purple', value: '#6d28d9' },
  { label: 'Muted Slate', value: '#64748b' },
];

const HIGHLIGHT_COLORS = [
  { label: 'None', value: '' },
  { label: 'Yellow', value: '#fef08a' },
  { label: 'Mint Green', value: '#bbf7d0' },
  { label: 'Soft Rose', value: '#fecdd3' },
  { label: 'Sky Blue', value: '#bae6fd' },
  { label: 'Soft Amber', value: '#fde68a' },
  { label: 'Soft Purple', value: '#e9d5ff' },
];

const SECTION_BG_COLORS = [
  { label: 'Default (None)', value: '' },
  { label: 'Pure White', value: '#ffffff' },
  { label: 'Soft Slate', value: '#f1f5f9' },
  { label: 'Warm Cream', value: '#fefce8' },
  { label: 'Soft Amber', value: '#fef3c7' },
  { label: 'Soft Rose', value: '#ffe4e6' },
  { label: 'Mint Green', value: '#dcfce7' },
  { label: 'Sky Blue', value: '#e0f2fe' },
  { label: 'Soft Lavender', value: '#ede9fe' },
  { label: 'Soft Peach', value: '#ffedd5' },
  { label: 'Midnight Navy', value: '#0f172a' },
  { label: 'Forest Green', value: '#0e6a33' },
  { label: 'Deep Rose', value: '#be123c' },
  { label: 'Royal Blue', value: '#1d4ed8' },
];

const toolbarBtnCls =
  'h-7 min-w-7 px-1.5 rounded-md border border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition shrink-0';

const activeBtnCls =
  'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300';

export const EmailRichTextEditor: React.FC<EmailRichTextEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write your message...',
  minHeight = '120px',
  className = '',
  backgroundColor = '',
  onBackgroundColorChange,
  greetingPrefix,
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>(value);
  const savedRangeRef = useRef<Range | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | 'sectionBg' | null>(null);
  const hasCustomBg = Boolean(backgroundColor && backgroundColor.trim());
  const isDarkBg = hasCustomBg && isDarkHexColor(backgroundColor);
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    block: 'p' as 'p' | 'h2' | 'h3',
  });
  const [isEmpty, setIsEmpty] = useState(() => !richTextToPlainText(value));

  // Sync external value changes (e.g. templates, duplicates, clearing after send)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastEmittedRef.current) return;
    el.innerHTML = plainOrRichToEditorHtml(value);
    lastEmittedRef.current = value;
    setIsEmpty(!richTextToPlainText(value));
  }, [value]);

  // Initial mount content
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = plainOrRichToEditorHtml(value);
    setIsEmpty(!richTextToPlainText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close color/highlight popover when clicking outside
  useEffect(() => {
    if (!openMenu) return;
    const onDocPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocPointerDown);
    document.addEventListener('touchstart', onDocPointerDown);
    return () => {
      document.removeEventListener('mousedown', onDocPointerDown);
      document.removeEventListener('touchstart', onDocPointerDown);
    };
  }, [openMenu]);

  const updateToolbarState = () => {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.commonAncestorContainer)) return;

    savedRangeRef.current = range.cloneRange();

    let node: Node | null = range.startContainer;
    let block: 'p' | 'h2' | 'h3' = 'p';
    while (node && node !== el) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = (node as HTMLElement).tagName.toLowerCase();
        if (tag === 'h2') {
          block = 'h2';
          break;
        }
        if (tag === 'h3' || tag === 'h4') {
          block = 'h3';
          break;
        }
      }
      node = node.parentNode;
    }

    try {
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        block,
      });
    } catch {
      setActiveFormats((prev) => ({ ...prev, block }));
    }
  };

  useEffect(() => {
    const onSelChange = () => updateToolbarState();
    document.addEventListener('selectionchange', onSelChange);
    return () => document.removeEventListener('selectionchange', onSelChange);
  }, []);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const rawHtml = el.innerHTML;
    const plain = richTextToPlainText(rawHtml);
    if (!plain) {
      lastEmittedRef.current = '';
      setIsEmpty(true);
      onChange('');
      return;
    }
    const clean = sanitizeEmailRichHtml(rawHtml);
    lastEmittedRef.current = clean;
    setIsEmpty(false);
    onChange(clean);
  };

  const restoreFocusAndSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const runExec = (command: string, commandValue?: string) => {
    restoreFocusAndSelection();
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // Ignore unsupported browsers
    }
    document.execCommand(command, false, commandValue);
    emitChange();
    updateToolbarState();
  };

  const applyBlockFormat = (tag: 'p' | 'h2' | 'h3') => {
    restoreFocusAndSelection();
    const targetTag = activeFormats.block === tag && tag !== 'p' ? 'p' : tag;
    document.execCommand('formatBlock', false, `<${targetTag}>`);
    emitChange();
    updateToolbarState();
  };

  const applyTextColor = (color: string) => {
    setOpenMenu(null);
    runExec('foreColor', color);
  };

  const applyHighlight = (color: string) => {
    setOpenMenu(null);
    restoreFocusAndSelection();
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // Ignore unsupported browsers
    }
    if (!color) {
      if (!document.execCommand('hiliteColor', false, 'transparent')) {
        document.execCommand('backColor', false, 'transparent');
      }
    } else if (!document.execCommand('hiliteColor', false, color)) {
      document.execCommand('backColor', false, color);
    }
    emitChange();
    updateToolbarState();
  };

  const clearFormatting = () => {
    setOpenMenu(null);
    restoreFocusAndSelection();
    document.execCommand('removeFormat', false);
    document.execCommand('formatBlock', false, '<p>');
    emitChange();
    updateToolbarState();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const plain = e.clipboardData.getData('text/plain');
    if (plain) {
      document.execCommand('insertText', false, plain);
      emitChange();
    }
  };

  const keepSelection = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
  };

  return (
    <div
      ref={containerRef}
      className={`rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-rose-500/40 transition ${className}`}
    >
      {/* Formatting Toolbar */}
      <div className="relative flex flex-wrap items-center gap-0.5 px-1.5 py-1 border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/60 rounded-t-lg">
        <button
          type="button"
          title="Heading"
          aria-label="Heading"
          onMouseDown={keepSelection}
          onClick={() => applyBlockFormat('h2')}
          className={`${toolbarBtnCls} ${activeFormats.block === 'h2' ? activeBtnCls : ''}`}
        >
          <Heading2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Heading</span>
        </button>
        <button
          type="button"
          title="Subheading"
          aria-label="Subheading"
          onMouseDown={keepSelection}
          onClick={() => applyBlockFormat('h3')}
          className={`${toolbarBtnCls} ${activeFormats.block === 'h3' ? activeBtnCls : ''}`}
        >
          <Heading3 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Subheading</span>
        </button>
        <button
          type="button"
          title="Normal text"
          aria-label="Normal text"
          onMouseDown={keepSelection}
          onClick={() => applyBlockFormat('p')}
          className={`${toolbarBtnCls} ${activeFormats.block === 'p' ? activeBtnCls : ''}`}
        >
          <Pilcrow className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          title="Bold"
          aria-label="Bold"
          onMouseDown={keepSelection}
          onClick={() => runExec('bold')}
          className={`${toolbarBtnCls} ${activeFormats.bold ? activeBtnCls : ''}`}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Italic"
          aria-label="Italic"
          onMouseDown={keepSelection}
          onClick={() => runExec('italic')}
          className={`${toolbarBtnCls} ${activeFormats.italic ? activeBtnCls : ''}`}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Underline"
          aria-label="Underline"
          onMouseDown={keepSelection}
          onClick={() => runExec('underline')}
          className={`${toolbarBtnCls} ${activeFormats.underline ? activeBtnCls : ''}`}
        >
          <Underline className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />

        {/* Text Color Picker */}
        <div className="relative">
          <button
            type="button"
            title="Text color"
            aria-label="Text color"
            onMouseDown={keepSelection}
            onClick={() => setOpenMenu((m) => (m === 'color' ? null : 'color'))}
            className={`${toolbarBtnCls} ${openMenu === 'color' ? activeBtnCls : ''}`}
          >
            <Palette className="w-3.5 h-3.5 text-rose-600" />
            <span className="hidden sm:inline">Color</span>
          </button>
          {openMenu === 'color' && (
            <div className="absolute left-0 top-full mt-1 z-30 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl w-44">
              <div className="text-[10px] font-bold uppercase text-slate-400 mb-1.5 px-0.5">
                Text Color
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TEXT_COLORS.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    title={swatch.label}
                    aria-label={swatch.label}
                    onMouseDown={keepSelection}
                    onClick={() => applyTextColor(swatch.value)}
                    className="w-6 h-6 rounded-full border border-slate-200 dark:border-slate-600 hover:scale-110 transition cursor-pointer"
                    style={{ backgroundColor: swatch.value }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Highlight Color Picker */}
        <div className="relative">
          <button
            type="button"
            title="Highlight text"
            aria-label="Highlight text"
            onMouseDown={keepSelection}
            onClick={() => setOpenMenu((m) => (m === 'highlight' ? null : 'highlight'))}
            className={`${toolbarBtnCls} ${openMenu === 'highlight' ? activeBtnCls : ''}`}
          >
            <Highlighter className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">Highlight</span>
          </button>
          {openMenu === 'highlight' && (
            <div className="absolute left-0 top-full mt-1 z-30 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl w-44">
              <div className="text-[10px] font-bold uppercase text-slate-400 mb-1.5 px-0.5">
                Highlight
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HIGHLIGHT_COLORS.map((swatch) => (
                  <button
                    key={swatch.label}
                    type="button"
                    title={swatch.label}
                    aria-label={swatch.label}
                    onMouseDown={keepSelection}
                    onClick={() => applyHighlight(swatch.value)}
                    className={`w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 hover:scale-110 transition cursor-pointer flex items-center justify-center text-[10px] font-black text-slate-500 ${
                      swatch.value ? '' : 'bg-white dark:bg-slate-800'
                    }`}
                    style={swatch.value ? { backgroundColor: swatch.value } : undefined}
                  >
                    {swatch.value ? '' : '×'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          title="Clear formatting"
          aria-label="Clear formatting"
          onMouseDown={keepSelection}
          onClick={clearFormatting}
          className={toolbarBtnCls}
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </button>

        {/* Section Background Color Picker (last button after Clear Formatting / Tx) */}
        {onBackgroundColorChange && (
          <div className="relative">
            <button
              type="button"
              title="Section background color"
              aria-label="Section background color"
              onMouseDown={keepSelection}
              onClick={() => setOpenMenu((m) => (m === 'sectionBg' ? null : 'sectionBg'))}
              className={`${toolbarBtnCls} ${openMenu === 'sectionBg' || hasCustomBg ? activeBtnCls : ''}`}
            >
              <span className="relative inline-flex items-center justify-center">
                <PaintBucket className="w-3.5 h-3.5" />
                {hasCustomBg && (
                  <span
                    className="w-3.5 h-1 rounded-full absolute -bottom-0.5 border border-black/15"
                    style={{ backgroundColor }}
                  />
                )}
              </span>
            </button>
            {openMenu === 'sectionBg' && (
              <div className="absolute right-0 top-full mt-1 z-30 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl w-52 space-y-2">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Section Background
                  </span>
                  {hasCustomBg && (
                    <button
                      type="button"
                      onMouseDown={keepSelection}
                      onClick={() => {
                        onBackgroundColorChange('');
                        setOpenMenu(null);
                      }}
                      className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SECTION_BG_COLORS.map((swatch) => {
                    const selected =
                      (swatch.value || '').toLowerCase() === (backgroundColor || '').toLowerCase();
                    return (
                      <button
                        key={swatch.label}
                        type="button"
                        title={swatch.label}
                        aria-label={swatch.label}
                        onMouseDown={keepSelection}
                        onClick={() => {
                          onBackgroundColorChange(swatch.value);
                          setOpenMenu(null);
                        }}
                        className={`w-6 h-6 rounded-full border hover:scale-110 transition cursor-pointer flex items-center justify-center text-[10px] font-black text-slate-500 ${
                          selected
                            ? 'ring-2 ring-rose-500 ring-offset-1 border-rose-500'
                            : 'border-slate-300 dark:border-slate-600'
                        } ${swatch.value ? '' : 'bg-white dark:bg-slate-800'}`}
                        style={swatch.value ? { backgroundColor: swatch.value } : undefined}
                      >
                        {swatch.value ? '' : '×'}
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    Custom color
                  </span>
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(backgroundColor) ? backgroundColor : '#fefce8'}
                    onChange={(e) => onBackgroundColorChange(e.target.value)}
                    aria-label="Pick custom section background color"
                    className="w-7 h-5 rounded border border-slate-300 dark:border-slate-600 cursor-pointer bg-transparent p-0"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Editable Content Area */}
      <div
        className="rounded-b-lg transition-colors"
        style={hasCustomBg ? { backgroundColor } : undefined}
      >
        {greetingPrefix && (
          <div
            className={`px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 border-b border-dashed select-none ${
              hasCustomBg
                ? isDarkBg
                  ? 'border-white/20 text-slate-50'
                  : 'border-slate-900/15 text-slate-900'
                : 'border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
            }`}
            aria-label="Automatic personalized greeting"
          >
            <span className="text-xs font-extrabold">{greetingPrefix}</span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                hasCustomBg && isDarkBg
                  ? 'bg-white/15 text-white/90'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300'
              }`}
            >
              Auto first name
            </span>
          </div>
        )}
        <div className="relative">
          {isEmpty && (
            <div
              className={`pointer-events-none select-none absolute inset-0 px-3 py-2 text-xs whitespace-pre-wrap leading-relaxed ${
                hasCustomBg
                  ? isDarkBg
                    ? 'text-white/50'
                    : 'text-slate-500/80'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {placeholder}
            </div>
          )}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={emitChange}
            onKeyUp={updateToolbarState}
            onMouseUp={updateToolbarState}
            onTouchEnd={updateToolbarState}
            onPaste={handlePaste}
            onBlur={emitChange}
            style={{ minHeight }}
            className={`px-3 py-2 text-xs leading-relaxed focus:outline-hidden break-words overflow-wrap-anywhere [&_h2]:text-lg [&_h2]:font-black [&_h2]:leading-snug [&_h2]:my-1.5 [&_h3]:text-sm [&_h3]:font-extrabold [&_h3]:leading-snug [&_h3]:my-1 [&_p]:my-1 [&_mark]:rounded [&_mark]:px-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 ${
              hasCustomBg
                ? isDarkBg
                  ? 'text-slate-50'
                  : 'text-slate-900'
                : 'text-slate-900 dark:text-white'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
