import { useEffect, useMemo, useRef, useState } from 'react';
import type { DiagramDiagnostic } from '../types/plantuml';
import { tokenizePlantUmlLine, type TokenKind } from '../utils/plantumlHighlighter';

interface CodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  onSave?: () => void;
  diagnostics: DiagramDiagnostic[];
  focusLine?: number | null;
  onFocusLineHandled?: () => void;
  fontSize?: number;
  lineHeight?: number;
  wordWrap?: boolean;
  showLineNumbers?: boolean;
  tabSize?: 2 | 4;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-slate-800 dark:text-slate-200',
  comment: 'text-slate-400 dark:text-slate-500 italic',
  directive: 'text-teal-700 dark:text-teal-300 font-semibold',
  keyword: 'text-sky-700 dark:text-sky-300 font-medium',
  string: 'text-amber-700 dark:text-amber-300',
  arrow: 'text-rose-700 dark:text-rose-300 font-semibold',
  color: 'text-emerald-700 dark:text-emerald-300',
  action: 'text-teal-800 dark:text-teal-200',
  punctuation: 'text-slate-500 dark:text-slate-400',
};

export function CodeEditor({
  value,
  onChange,
  onSave,
  diagnostics,
  focusLine,
  onFocusLineHandled,
  fontSize = 13,
  lineHeight = 1.65,
  wordWrap = false,
  showLineNumbers = true,
  tabSize = 2,
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });

  const lineHeightPx = Math.max(16, Math.round(fontSize * lineHeight));
  const gutterVisible = showLineNumbers && !wordWrap;

  const lines = useMemo(() => value.split('\n'), [value]);

  const diagByLine = useMemo(() => {
    const map = new Map<number, DiagramDiagnostic>();
    for (const d of diagnostics) {
      if (!map.has(d.line) || d.level === 'error') {
        map.set(d.line, d);
      }
    }
    return map;
  }, [diagnostics]);

  const tokenizedLines = useMemo(
    () => lines.map((line) => tokenizePlantUmlLine(line)),
    [lines]
  );

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const updateCursor = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart ?? 0;
    const before = value.slice(0, pos);
    const parts = before.split('\n');
    setCursor({ line: parts.length, col: parts[parts.length - 1].length + 1 });
  };

  useEffect(() => {
    if (!focusLine || focusLine < 1) return;
    const ta = textareaRef.current;
    if (!ta) return;
    const targetScroll = Math.max(0, (focusLine - 3) * lineHeightPx);
    ta.scrollTop = targetScroll;
    syncScroll();
    // Place caret at start of target line
    let offset = 0;
    for (let i = 0; i < focusLine - 1 && i < lines.length; i++) {
      offset += lines[i].length + 1;
    }
    ta.focus();
    ta.setSelectionRange(offset, offset);
    setCursor({ line: focusLine, col: 1 });
    onFocusLineHandled?.();
  }, [focusLine, lineHeightPx, lines, onFocusLineHandled]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSave?.();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const spaces = ' '.repeat(tabSize);
      const next = value.slice(0, start) + spaces + value.slice(end);
      onChange(next);
      window.requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + tabSize;
        updateCursor();
      });
    }
  };

  const editorMetricsStyle = {
    fontSize: `${fontSize}px`,
    lineHeight: `${lineHeightPx}px`,
    tabSize,
  };

  const wrapClass = wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre';

  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-slate-900">
      <div
        style={editorMetricsStyle}
        className="flex-1 min-h-0 relative flex overflow-hidden font-mono [font-variant-ligatures:none] [font-feature-settings:'liga'_0,'calt'_0]"
      >
        {/* Line Numbers Gutter */}
        {gutterVisible && (
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="select-none shrink-0 w-12 py-4 pr-2.5 text-right bg-slate-50/80 dark:bg-slate-950/60 border-r border-slate-200 dark:border-slate-800 overflow-hidden tabular-nums"
          >
            {lines.map((_, idx) => {
              const lineNo = idx + 1;
              const diag = diagByLine.get(lineNo);
              const isActive = cursor.line === lineNo;
              return (
                <div
                  key={lineNo}
                  style={{ height: `${lineHeightPx}px`, fontSize: `${Math.max(10.5, fontSize - 1)}px` }}
                  className={
                    diag?.level === 'error'
                      ? 'text-rose-600 dark:text-rose-400 font-semibold'
                      : diag?.level === 'warning'
                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                      : isActive
                      ? 'text-slate-900 dark:text-slate-100 font-medium'
                      : 'text-slate-400 dark:text-slate-600'
                  }
                  title={diag?.message}
                >
                  {lineNo}
                </div>
              );
            })}
          </div>
        )}

        {/* Highlighted Overlay + Editable Textarea */}
        <div className="relative flex-1 min-w-0 h-full overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            style={editorMetricsStyle}
            className={`pointer-events-none absolute inset-0 m-0 py-4 px-4 overflow-hidden font-mono ${wrapClass}`}
          >
            {tokenizedLines.map((tokens, idx) => {
              const lineNo = idx + 1;
              const diag = diagByLine.get(lineNo);
              return (
                <div
                  key={lineNo}
                  style={wordWrap ? { minHeight: `${lineHeightPx}px` } : { height: `${lineHeightPx}px` }}
                  className={
                    diag?.level === 'error'
                      ? 'bg-rose-500/10'
                      : diag?.level === 'warning'
                      ? 'bg-amber-500/10'
                      : cursor.line === lineNo
                      ? 'bg-slate-100/80 dark:bg-slate-800/40'
                      : ''
                  }
                >
                  {tokens.length === 0 ? (
                    '\u200B'
                  ) : (
                    tokens.map((tok, ti) => (
                      <span key={ti} className={TOKEN_CLASSES[tok.kind]}>
                        {tok.text}
                      </span>
                    ))
                  )}
                </div>
              );
            })}
          </pre>

          <textarea
            ref={textareaRef}
            aria-label="PlantUML source code editor"
            data-testid="puml-editor"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              window.requestAnimationFrame(updateCursor);
            }}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            onClick={updateCursor}
            onKeyUp={updateCursor}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap={wordWrap ? 'soft' : 'off'}
            style={editorMetricsStyle}
            className={`absolute inset-0 w-full h-full resize-none border-0 bg-transparent py-4 px-4 font-mono text-transparent caret-slate-900 dark:caret-teal-300 selection:bg-teal-500/25 ${wrapClass} overflow-auto focus:outline-none`}
          />
        </div>
      </div>

      {/* Quiet Editor Metadata Footer */}
      <div className="shrink-0 h-8 px-4 flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <div className="flex items-center gap-2 truncate">
          <span>Ln {cursor.line}, Col {cursor.col}</span>
          <span aria-hidden="true">·</span>
          <span>{lines.length} lines</span>
          <span aria-hidden="true">·</span>
          <span>{value.length} chars</span>
        </div>
        <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
          Ctrl+S to save
        </span>
      </div>
    </div>
  );
}
