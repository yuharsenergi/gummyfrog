import type { DiagramCollection, DiagramThemeId, WorkspaceFile } from '../types/plantuml';
import {
  isAccentColorId,
  isUiThemePresetId,
  type AccentColorId,
  type UiThemePresetId,
} from './uiThemes';

export const SESSION_STORAGE_KEY = 'puml-studio-session-v1';
export const BACKUP_STORAGE_KEY = 'puml-studio-session-backup-v1';

// Legacy keys used before unified session persistence
const LEGACY_KEYS = {
  files: 'puml-studio-files-v2',
  collections: 'puml-studio-collections-v2',
  active: 'puml-studio-active-v2',
  prefs: 'puml-studio-prefs-v2',
} as const;

export type SessionViewMode = 'split' | 'editor' | 'preview';
export type SplitOrientation = 'horizontal' | 'vertical';

export interface SessionPrefs {
  uiTheme: 'light' | 'dark';
  themePreset: UiThemePresetId;
  accentColor: AccentColorId;
  diagramTheme: DiagramThemeId;
  pngScale: 1 | 2 | 3;
  showGrid: boolean;
  transparentBg: boolean;
  sidebarOpen: boolean;
  splitOrientation: SplitOrientation;
  editorFontSize: number;
  editorLineHeight: number;
  wordWrap: boolean;
  showLineNumbers: boolean;
  tabSize: 2 | 4;
}

export interface WorkspaceSession {
  version: 1;
  savedAt: number;
  collections: DiagramCollection[];
  files: WorkspaceFile[];
  activeFileId: string;
  viewMode: SessionViewMode;
  prefs: SessionPrefs;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEFAULT_SESSION_PREFS: SessionPrefs = {
  uiTheme: 'light',
  themePreset: 'paper',
  accentColor: 'teal',
  diagramTheme: 'clean',
  pngScale: 2,
  showGrid: true,
  transparentBg: false,
  sidebarOpen: true,
  splitOrientation: 'horizontal',
  editorFontSize: 13,
  editorLineHeight: 1.65,
  wordWrap: false,
  showLineNumbers: true,
  tabSize: 2,
};

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isValidCollection(val: unknown): val is DiagramCollection {
  if (!val || typeof val !== 'object') return false;
  const c = val as Record<string, unknown>;
  return typeof c.id === 'string' && typeof c.name === 'string';
}

function isValidFile(val: unknown): val is WorkspaceFile {
  if (!val || typeof val !== 'object') return false;
  const f = val as Record<string, unknown>;
  return typeof f.id === 'string' && typeof f.name === 'string' && typeof f.content === 'string';
}

function normalizeSession(raw: unknown): WorkspaceSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.files) || !Array.isArray(obj.collections)) return null;

  const collections = obj.collections.filter(isValidCollection).map((c) => ({
    ...c,
    collapsed: Boolean(c.collapsed),
    source: c.source === 'local-folder' ? 'local-folder' : 'workspace',
    createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
  })) as DiagramCollection[];

  const files = obj.files.filter(isValidFile).map((f) => ({
    ...f,
    path: typeof f.path === 'string' ? f.path : f.name,
    savedContent: typeof f.savedContent === 'string' ? f.savedContent : f.content,
    updatedAt: typeof f.updatedAt === 'number' ? f.updatedAt : Date.now(),
    source:
      f.source === 'local-file'
        ? 'local-file'
        : f.source === 'local-folder'
        ? 'workspace'
        : 'workspace',
  })) as WorkspaceFile[];

  if (files.length === 0 && collections.length === 0 && obj.version !== 1) return null;

  const rawPrefs = (obj.prefs && typeof obj.prefs === 'object' ? obj.prefs : {}) as Partial<SessionPrefs>;
  const uiTheme: 'light' | 'dark' = rawPrefs.uiTheme === 'dark' ? 'dark' : 'light';
  const themePreset: UiThemePresetId = isUiThemePresetId(rawPrefs.themePreset)
    ? rawPrefs.themePreset
    : uiTheme === 'dark'
    ? 'obsidian'
    : 'paper';
  const accentColor: AccentColorId = isAccentColorId(rawPrefs.accentColor)
    ? rawPrefs.accentColor
    : 'teal';
  const editorFontSize =
    typeof rawPrefs.editorFontSize === 'number' && Number.isFinite(rawPrefs.editorFontSize)
      ? Math.min(20, Math.max(11, rawPrefs.editorFontSize))
      : DEFAULT_SESSION_PREFS.editorFontSize;
  const editorLineHeight =
    typeof rawPrefs.editorLineHeight === 'number' && Number.isFinite(rawPrefs.editorLineHeight)
      ? Math.min(2.0, Math.max(1.25, Number(rawPrefs.editorLineHeight.toFixed(2))))
      : DEFAULT_SESSION_PREFS.editorLineHeight;

  const prefs: SessionPrefs = {
    uiTheme,
    themePreset,
    accentColor,
    diagramTheme:
      rawPrefs.diagramTheme === 'classic' ||
      rawPrefs.diagramTheme === 'blueprint' ||
      rawPrefs.diagramTheme === 'monochrome' ||
      rawPrefs.diagramTheme === 'dark'
        ? rawPrefs.diagramTheme
        : 'clean',
    pngScale: rawPrefs.pngScale === 1 || rawPrefs.pngScale === 3 ? rawPrefs.pngScale : 2,
    showGrid: typeof rawPrefs.showGrid === 'boolean' ? rawPrefs.showGrid : true,
    transparentBg: typeof rawPrefs.transparentBg === 'boolean' ? rawPrefs.transparentBg : false,
    sidebarOpen: typeof rawPrefs.sidebarOpen === 'boolean' ? rawPrefs.sidebarOpen : true,
    splitOrientation: rawPrefs.splitOrientation === 'vertical' ? 'vertical' : 'horizontal',
    editorFontSize,
    editorLineHeight,
    wordWrap: typeof rawPrefs.wordWrap === 'boolean' ? rawPrefs.wordWrap : false,
    showLineNumbers: typeof rawPrefs.showLineNumbers === 'boolean' ? rawPrefs.showLineNumbers : true,
    tabSize: rawPrefs.tabSize === 4 ? 4 : 2,
  };

  const viewMode: SessionViewMode =
    obj.viewMode === 'editor' || obj.viewMode === 'preview' ? obj.viewMode : 'split';

  const activeFileId =
    typeof obj.activeFileId === 'string' && files.some((f) => f.id === obj.activeFileId)
      ? obj.activeFileId
      : files[0]?.id ?? '';

  return {
    version: 1,
    savedAt: typeof obj.savedAt === 'number' ? obj.savedAt : Date.now(),
    collections,
    files,
    activeFileId,
    viewMode,
    prefs,
  };
}

export function loadWorkspaceSession(storage?: StorageLike | null): WorkspaceSession | null {
  const store = storage ?? getDefaultStorage();
  if (!store) return null;

  try {
    const raw = store.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = normalizeSession(JSON.parse(raw));
      if (parsed) return parsed;
    }
  } catch {
    // Corrupted session JSON falls through to legacy keys
  }

  // Seamless migration from earlier multi-key storage
  try {
    const rawFiles = store.getItem(LEGACY_KEYS.files);
    const rawCols = store.getItem(LEGACY_KEYS.collections);
    if (rawFiles && rawCols) {
      const rawActive = store.getItem(LEGACY_KEYS.active) ?? '';
      const rawPrefs = store.getItem(LEGACY_KEYS.prefs);
      return normalizeSession({
        version: 1,
        savedAt: Date.now(),
        collections: JSON.parse(rawCols),
        files: JSON.parse(rawFiles),
        activeFileId: rawActive,
        viewMode: 'split',
        prefs: rawPrefs ? JSON.parse(rawPrefs) : DEFAULT_SESSION_PREFS,
      });
    }
  } catch {
    // Ignore malformed legacy state
  }

  return null;
}

export function saveWorkspaceSession(
  session: Omit<WorkspaceSession, 'version' | 'savedAt'> & { savedAt?: number },
  storage?: StorageLike | null
): number | null {
  const store = storage ?? getDefaultStorage();
  const savedAt = session.savedAt ?? Date.now();
  if (!store) return null;

  const payload: WorkspaceSession = {
    version: 1,
    savedAt,
    collections: session.collections,
    files: session.files,
    activeFileId: session.activeFileId,
    viewMode: session.viewMode,
    prefs: session.prefs,
  };

  try {
    store.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function saveSessionBackup(
  session: Omit<WorkspaceSession, 'version' | 'savedAt'> & { savedAt?: number },
  storage?: StorageLike | null
): number | null {
  const store = storage ?? getDefaultStorage();
  const savedAt = session.savedAt ?? Date.now();
  if (!store) return null;

  const payload: WorkspaceSession = {
    version: 1,
    savedAt,
    collections: session.collections,
    files: session.files,
    activeFileId: session.activeFileId,
    viewMode: session.viewMode,
    prefs: session.prefs,
  };

  try {
    store.setItem(BACKUP_STORAGE_KEY, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function loadSessionBackup(storage?: StorageLike | null): WorkspaceSession | null {
  const store = storage ?? getDefaultStorage();
  if (!store) return null;

  try {
    const raw = store.getItem(BACKUP_STORAGE_KEY);
    if (!raw) return null;
    return normalizeSession(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearBackupStorage(storage?: StorageLike | null): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  try {
    store.removeItem(BACKUP_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function clearAllSessionStorage(storage?: StorageLike | null): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  try {
    store.removeItem(SESSION_STORAGE_KEY);
    store.removeItem(BACKUP_STORAGE_KEY);
    store.removeItem(LEGACY_KEYS.files);
    store.removeItem(LEGACY_KEYS.collections);
    store.removeItem(LEGACY_KEYS.active);
    store.removeItem(LEGACY_KEYS.prefs);
  } catch {
    // Ignore storage removal errors
  }
}

export function formatCacheTime(timestamp: number | null): string {
  if (!timestamp) return '--:--';
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface DiagramTypeTag {
  label: 'SEQ' | 'ACT' | 'CLS' | 'ERD' | 'CMP' | 'USE' | 'STA' | 'MAP' | 'UML';
  className: string;
}

/**
 * Fast, lightweight tag classifier for rendering Postman-style colored labels
 * beside each PlantUML file in the Collections drawer.
 */
export function getDiagramTypeTag(source: string): DiagramTypeTag {
  const text = source.toLowerCase();

  if (text.includes('@startmindmap')) {
    return { label: 'MAP', className: 'text-lime-700 dark:text-lime-400' };
  }
  if (/\bentity\s+["\w]/m.test(text)) {
    return { label: 'ERD', className: 'text-amber-700 dark:text-amber-400' };
  }
  if (/\b(class|interface|abstract\s+class|enum)\s+["\w]/m.test(text)) {
    return { label: 'CLS', className: 'text-indigo-700 dark:text-indigo-400' };
  }
  if (/\b(start|stop|fork|repeat|partition|elseif)\b/m.test(text) && /:[^;]+;/.test(text)) {
    return { label: 'ACT', className: 'text-sky-700 dark:text-sky-400' };
  }
  if (/\[\*\]\s*-->|-->\s*\[\*\]|\bstate\s+["\w]/m.test(text)) {
    return { label: 'STA', className: 'text-rose-700 dark:text-rose-400' };
  }
  if (/\busecase\b|\brectangle\b.*\(/.test(text)) {
    return { label: 'USE', className: 'text-cyan-700 dark:text-cyan-400' };
  }
  if (/\b(component|node|cloud|package|folder|frame|artifact)\b/m.test(text) && /\[[^\]]+\]/.test(text)) {
    return { label: 'CMP', className: 'text-violet-700 dark:text-violet-400' };
  }
  if (/\b(participant|actor|boundary|control|database|queue|autonumber)\b/m.test(text) || /->|-->/.test(text)) {
    return { label: 'SEQ', className: 'text-emerald-700 dark:text-emerald-400' };
  }
  return { label: 'UML', className: 'text-slate-500 dark:text-slate-400' };
}
