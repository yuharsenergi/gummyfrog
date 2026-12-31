import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Columns2,
  Copy,
  Grid3X3,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Rows2,
} from 'lucide-react';
import type { DiagramKind, RenderResult } from '../types/plantuml';
import type { SplitOrientation } from '../utils/sessionStorage';

interface PreviewCanvasProps {
  result: RenderResult;
  showGrid: boolean;
  onToggleGrid: () => void;
  transparentBg: boolean;
  onToggleTransparentBg: () => void;
  onJumpToLine: (line: number) => void;
  isDarkUi: boolean;
  splitOrientation?: SplitOrientation;
  onChangeSplitOrientation?: (next: SplitOrientation) => void;
}

const KIND_LABELS: Record<DiagramKind, string> = {
  sequence: 'Sequence Diagram',
  activity: 'Activity / Flowchart',
  class: 'Class / ER Diagram',
  component: 'Component Diagram',
  usecase: 'Use Case Diagram',
  state: 'State Diagram',
  mindmap: 'MindMap',
  unknown: 'Unrecognized',
};

function encodeSvgDataUrl(svg: string): string {
  const utf8 = unescape(encodeURIComponent(svg));
  return `data:image/svg+xml;base64,${btoa(utf8)}`;
}

export function PreviewCanvas({
  result,
  showGrid,
  onToggleGrid,
  transparentBg,
  onToggleTransparentBg,
  onJumpToLine,
  isDarkUi,
  splitOrientation = 'horizontal',
  onChangeSplitOrientation,
}: PreviewCanvasProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [showWarnings, setShowWarnings] = useState(false);

  const svgDataUrl = useMemo(() => encodeSvgDataUrl(result.svg), [result.svg]);

  const fitToView = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const availW = Math.max(120, rect.width - 64);
    const availH = Math.max(120, rect.height - 64);
    const scaleX = availW / Math.max(1, result.width);
    const scaleY = availH / Math.max(1, result.height);
    const nextZoom = Math.min(1.25, Math.max(0.25, Math.min(scaleX, scaleY)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: 0, y: 0 });
  }, [result.width, result.height]);

  useEffect(() => {
    fitToView();
  }, [result.kind, result.title, fitToView]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === 'undefined') return;
    let timer: number | null = null;
    const ro = new ResizeObserver(() => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => fitToView(), 80);
    });
    ro.observe(vp);
    return () => {
      if (timer) window.clearTimeout(timer);
      ro.disconnect();
    };
  }, [fitToView]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) {
      // Allow direct scroll wheel zoom for smooth diagram inspection
      e.preventDefault();
    } else {
      e.preventDefault();
    }
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((prev) => Number(Math.min(3.0, Math.max(0.2, prev * factor)).toFixed(2)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    setPan({
      x: dragStartRef.current.px + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.py + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleCopySvg = async () => {
    try {
      await navigator.clipboard.writeText(result.svg);
      setCopiedSvg(true);
      window.setTimeout(() => setCopiedSvg(false), 1600);
    } catch {
      // Ignore clipboard failure in restricted iframe
    }
  };

  const diagCount = result.diagnostics.length;

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-100 dark:bg-slate-950">
      {/* Compact Preview Control Strip */}
      <div className="shrink-0 h-10 px-2.5 flex items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-1.5 min-w-0 text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 hidden sm:inline">
            {KIND_LABELS[result.kind]}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden 2xl:inline">·</span>
          <span className="tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 hidden 2xl:inline">
            {result.width}×{result.height}px
          </span>
          {diagCount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">·</span>
              <button
                type="button"
                onClick={() => setShowWarnings((prev) => !prev)}
                className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline font-medium whitespace-nowrap shrink-0 cursor-pointer"
                aria-expanded={showWarnings}
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                {diagCount} {diagCount === 1 ? 'note' : 'notes'}
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.max(0.2, z - 0.15).toFixed(2)))}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Zoom out"
            title="Zoom out"
          >
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="px-1.5 py-1 rounded-md text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Reset to 100%"
            aria-label={`Zoom level ${Math.round(zoom * 100)} percent, click to reset`}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.min(3.0, z + 0.15).toFixed(2)))}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Zoom in"
            title="Zoom in"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitToView}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Fit diagram to view"
            title="Fit to view"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors hidden sm:inline-flex cursor-pointer"
            aria-label="Reset pan and zoom"
            title="Reset view"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <button
            type="button"
            onClick={onToggleGrid}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              showGrid
                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            aria-label="Toggle drafting grid"
            aria-pressed={showGrid}
            title="Toggle grid"
          >
            <Grid3X3 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleTransparentBg}
            className={`px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              transparentBg
                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            aria-pressed={transparentBg}
            title="Use transparent background for exports"
          >
            Transparent
          </button>
          <button
            type="button"
            onClick={handleCopySvg}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Copy SVG markup"
            title="Copy SVG code"
          >
            {copiedSvg ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Diagnostics Panel */}
      {showWarnings && diagCount > 0 && (
        <div
          role="region"
          aria-label="Parser diagnostics"
          className="shrink-0 max-h-36 overflow-y-auto px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 text-xs"
        >
          <ul className="space-y-1">
            {result.diagnostics.map((d, i) => (
              <li key={i} className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <button
                  type="button"
                  onClick={() => onJumpToLine(d.line)}
                  className="font-mono tabular-nums underline hover:text-amber-700 dark:hover:text-amber-100 shrink-0 cursor-pointer"
                >
                  L{d.line}
                </button>
                <span>{d.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Interactive Pan/Zoom Stage */}
      <div
        ref={viewportRef}
        data-testid="preview-viewport"
        data-diagram-kind={result.kind}
        data-element-count={result.elementCount}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={fitToView}
        className={`flex-1 min-h-0 relative overflow-hidden flex items-center justify-center select-none ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        } ${
          showGrid
            ? isDarkUi
              ? 'drafting-grid-dark'
              : 'drafting-grid-light'
            : isDarkUi
            ? 'bg-slate-950'
            : 'bg-slate-100'
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
          className={`transition-shadow duration-150 ${
            transparentBg
              ? 'shadow-none border border-dashed border-slate-300 dark:border-slate-700'
              : 'shadow-sm border border-slate-200/80 dark:border-slate-800 rounded-md overflow-hidden'
          }`}
        >
          <img
            src={svgDataUrl}
            alt={result.title ? `Diagram preview: ${result.title}` : `${KIND_LABELS[result.kind]} preview`}
            data-testid="diagram-svg-img"
            draggable={false}
            width={Math.round(result.width * zoom)}
            height={Math.round(result.height * zoom)}
            className="block max-w-none pointer-events-none"
          />
        </div>
      </div>

      {/* Quiet Preview Footer */}
      <div className="shrink-0 h-8 px-3 sm:px-4 flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2 tabular-nums truncate">
          <span>{result.elementCount} {result.elementCount === 1 ? 'element' : 'elements'}</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">Drag to pan · Scroll to zoom</span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="whitespace-nowrap">
            {diagCount === 0 ? 'Valid syntax' : `${diagCount} ${diagCount === 1 ? 'warning' : 'warnings'}`}
          </span>

          {onChangeSplitOrientation && (
            <>
              <span aria-hidden="true" className="hidden md:block h-3.5 w-px bg-slate-200 dark:bg-slate-700" />
              <div
                role="group"
                aria-label="Split layout orientation"
                className="hidden md:inline-flex items-center p-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80"
              >
                <button
                  type="button"
                  onClick={() => onChangeSplitOrientation('horizontal')}
                  aria-pressed={splitOrientation === 'horizontal'}
                  aria-label="Side by side layout"
                  title="Side by side (Editor left, Preview right)"
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    splitOrientation === 'horizontal'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSplitOrientation('vertical')}
                  aria-pressed={splitOrientation === 'vertical'}
                  aria-label="Top and bottom layout"
                  title="Top & bottom (Editor top, Preview bottom)"
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    splitOrientation === 'vertical'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Rows2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
