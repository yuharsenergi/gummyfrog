import { useEffect, useState } from 'react';
import {
  Check,
  Eraser,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { DiagramThemeId } from '../types/plantuml';
import { DIAGRAM_THEME_LIST } from '../utils/plantumlThemes';
import type { SessionPrefs } from '../utils/sessionStorage';
import {
  ACCENT_COLORS,
  UI_THEME_PRESETS,
  type AccentColorId,
  type UiThemePreset,
} from '../utils/uiThemes';

interface SettingsModalProps {
  open: boolean;
  prefs: SessionPrefs;
  fileCount: number;
  collectionCount: number;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<SessionPrefs>) => void;
  onResetThemeDefaults: () => void;
  onClearSavedTabs: () => void;
  onResetAll: () => void;
}

type ConfirmAction = 'none' | 'tabs' | 'all';

export function SettingsModal({
  open,
  prefs,
  fileCount,
  collectionCount,
  onClose,
  onUpdatePrefs,
  onResetThemeDefaults,
  onClearSavedTabs,
  onResetAll,
}: SettingsModalProps) {
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>('none');

  useEffect(() => {
    if (!open) {
      setConfirmAction('none');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmAction !== 'none') {
          setConfirmAction('none');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, confirmAction, onClose]);

  if (!open) return null;

  const darkPresets = UI_THEME_PRESETS.filter((p) => p.mode === 'dark');
  const lightPresets = UI_THEME_PRESETS.filter((p) => p.mode === 'light');

  const handleSelectMode = (mode: 'dark' | 'light') => {
    const currentPreset = UI_THEME_PRESETS.find((p) => p.id === prefs.themePreset);
    if (currentPreset && currentPreset.mode === mode) {
      onUpdatePrefs({ uiTheme: mode });
      return;
    }
    onUpdatePrefs({
      uiTheme: mode,
      themePreset: mode === 'dark' ? 'obsidian' : 'paper',
    });
  };

  const handleSelectPreset = (preset: UiThemePreset) => {
    onUpdatePrefs({
      uiTheme: preset.mode,
      themePreset: preset.id,
    });
  };

  const handleSelectAccent = (accentId: AccentColorId) => {
    onUpdatePrefs({ accentColor: accentId });
  };

  const renderPresetCard = (preset: UiThemePreset) => {
    const selected = prefs.themePreset === preset.id;
    return (
      <button
        key={preset.id}
        type="button"
        onClick={() => handleSelectPreset(preset)}
        aria-pressed={selected}
        className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors cursor-pointer ${
          selected
            ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/35'
            : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-1.5">
              {preset.swatches.map((hex, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  style={{ backgroundColor: hex }}
                  className="w-3.5 h-3.5 rounded-[4px] border border-slate-300/60 dark:border-slate-600/80 shrink-0"
                />
              ))}
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {preset.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              {preset.description}
            </div>
          </div>
          {selected && (
            <Check
              className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[460px] max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <h2
              id="settings-modal-title"
              className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              Theme &amp; Editor Customization
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              All preferences are automatically saved in your local browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          {/* Appearance Mode */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Appearance Mode
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectMode('dark')}
                aria-pressed={prefs.uiTheme === 'dark'}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  prefs.uiTheme === 'dark'
                    ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                Dark Mode
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('light')}
                aria-pressed={prefs.uiTheme === 'light'}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  prefs.uiTheme === 'light'
                    ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                Light Mode
              </button>
            </div>
          </section>

          {/* Dark Theme Presets */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Dark Theme Presets
            </h3>
            <div className="space-y-2">{darkPresets.map(renderPresetCard)}</div>
          </section>

          {/* Light Theme Presets */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Light Theme Presets
            </h3>
            <div className="space-y-2">{lightPresets.map(renderPresetCard)}</div>
          </section>

          {/* Accent Color */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Accent Color
            </h3>
            <div className="flex flex-wrap gap-2">
              {ACCENT_COLORS.map((accent) => {
                const selected = prefs.accentColor === accent.id;
                return (
                  <button
                    key={accent.id}
                    type="button"
                    onClick={() => handleSelectAccent(accent.id)}
                    aria-pressed={selected}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-slate-900 dark:text-slate-100'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: accent.swatch }}
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                    />
                    {accent.name}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Editor Font Size & Line Height */}
          <section className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="settings-font-size" className="font-semibold text-slate-600 dark:text-slate-300">
                  Editor Font Size
                </label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {prefs.editorFontSize}px
                </span>
              </div>
              <input
                id="settings-font-size"
                type="range"
                min={11}
                max={20}
                step={0.5}
                value={prefs.editorFontSize}
                onChange={(e) => onUpdatePrefs({ editorFontSize: Number(e.target.value) })}
                className="w-full puml-range cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="settings-line-height" className="font-semibold text-slate-600 dark:text-slate-300">
                  Line Height
                </label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {prefs.editorLineHeight.toFixed(2)}
                </span>
              </div>
              <input
                id="settings-line-height"
                type="range"
                min={1.25}
                max={2.0}
                step={0.05}
                value={prefs.editorLineHeight}
                onChange={(e) => onUpdatePrefs({ editorLineHeight: Number(e.target.value) })}
                className="w-full puml-range cursor-pointer"
              />
            </div>

            {/* Diagram Rendering Theme */}
            <div className="space-y-1.5">
              <label htmlFor="settings-diagram-theme" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Diagram Render Theme
              </label>
              <select
                id="settings-diagram-theme"
                value={prefs.diagramTheme}
                onChange={(e) => onUpdatePrefs({ diagramTheme: e.target.value as DiagramThemeId })}
                className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {DIAGRAM_THEME_LIST.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Editor Behavior Toggles */}
          <section className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ wordWrap: !prefs.wordWrap })}
              aria-pressed={prefs.wordWrap}
              className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                prefs.wordWrap
                  ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
              }`}
            >
              Word Wrap: {prefs.wordWrap ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ showLineNumbers: !prefs.showLineNumbers })}
              aria-pressed={prefs.showLineNumbers}
              className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                prefs.showLineNumbers
                  ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
              }`}
            >
              Line Nos: {prefs.showLineNumbers ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ showGrid: !prefs.showGrid })}
              aria-pressed={prefs.showGrid}
              className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                prefs.showGrid
                  ? 'border-teal-600 dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
              }`}
            >
              Preview Grid: {prefs.showGrid ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ tabSize: prefs.tabSize === 2 ? 4 : 2 })}
              className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 text-xs font-semibold transition-colors cursor-pointer"
            >
              Tab: {prefs.tabSize} spaces
            </button>
          </section>

          {/* Local Browser Cache & Session Controls */}
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Browser Cache &amp; Session
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Currently caching {collectionCount} {collectionCount === 1 ? 'collection' : 'collections'} and {fileCount} {fileCount === 1 ? 'diagram' : 'diagrams'} in local browser storage.
              </p>
            </div>

            {confirmAction === 'none' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction('tabs')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500/60 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Clear Saved Tabs
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('all')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Reset All
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/35 p-3 space-y-2.5">
                <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  {confirmAction === 'tabs'
                    ? 'Clear all saved collections, diagrams, and backups? Your current theme, accent color, and editor preferences will be kept.'
                    : 'Reset everything in local browser storage—including all saved diagrams, collections, theme presets, accent color, and editor settings?'}
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction('none')}
                    className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const action = confirmAction;
                      setConfirmAction('none');
                      if (action === 'tabs') {
                        onClearSavedTabs();
                      } else {
                        onResetAll();
                      }
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold text-white cursor-pointer ${
                      confirmAction === 'all'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {confirmAction === 'tabs' ? 'Confirm Clear Tabs' : 'Confirm Reset All'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-white dark:bg-slate-900">
          <button
            type="button"
            onClick={onResetThemeDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
