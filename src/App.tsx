import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  FileDown,
  FolderOpen,
  ImageDown,
  Info,
  Moon,
  PanelLeftOpen,
  Save,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { CodeEditor } from './components/CodeEditor';
import { ConfirmModal } from './components/ConfirmModal';
import { FileSidebar } from './components/FileSidebar';
import { PreviewCanvas } from './components/PreviewCanvas';
import { SettingsModal } from './components/SettingsModal';
import { SyntaxGuideModal } from './components/SyntaxGuideModal';
import type { DiagramCollection, WorkspaceFile } from './types/plantuml';
import {
  buildAllCollectionsBundle,
  buildSingleCollectionBundle,
  createCollection,
  downloadCollectionJson,
  moveFileToCollection,
  parseCollectionImport,
} from './utils/collectionStorage';
import { exportPngFile, exportSvgFile } from './utils/exportDiagram';
import {
  downloadPumlFile,
  ensurePumlExtension,
  isPlantUmlFilename,
  openLocalDirectoryViaPicker,
  openLocalFilesViaPicker,
  readFilesFromDirectory,
  saveAsLocalFile,
  supportsDirectoryPicker,
  supportsOpenFilePicker,
  writeToFileHandle,
  type FsDirectoryHandle,
  type FsFileHandle,
} from './utils/localFiles';
import { renderPlantUml } from './utils/plantumlSvgRenderer';
import {
  createInitialCollections,
  createInitialWorkspaceFiles,
  DIAGRAM_TEMPLATES,
  type DiagramTemplate,
} from './utils/plantumlTemplates';
import { DIAGRAM_THEMES } from './utils/plantumlThemes';
import {
  clearAllSessionStorage,
  clearBackupStorage,
  DEFAULT_SESSION_PREFS,
  formatCacheTime,
  loadSessionBackup,
  loadWorkspaceSession,
  saveSessionBackup,
  saveWorkspaceSession,
  type SessionPrefs,
  type SessionViewMode,
  type SplitOrientation,
  type WorkspaceSession,
} from './utils/sessionStorage';
import { applyUiThemeToRoot, getUiThemePreset } from './utils/uiThemes';

type ViewMode = SessionViewMode;
type MobileTab = 'editor' | 'preview';

function buildInitialSession(): { session: WorkspaceSession; restoredFromCache: boolean } {
  const cached = loadWorkspaceSession();
  if (cached) {
    return { session: cached, restoredFromCache: true };
  }
  const initialCollections = createInitialCollections();
  const initialFiles = createInitialWorkspaceFiles();
  return {
    restoredFromCache: false,
    session: {
      version: 1,
      savedAt: Date.now(),
      collections: initialCollections,
      files: initialFiles,
      activeFileId: initialFiles[0]?.id ?? '',
      viewMode: 'split',
      prefs: DEFAULT_SESSION_PREFS,
    },
  };
}

export default function App() {
  const initialRef = useRef<{ session: WorkspaceSession; restoredFromCache: boolean } | null>(null);
  if (!initialRef.current) {
    initialRef.current = buildInitialSession();
  }
  const boot = initialRef.current;

  const [collections, setCollections] = useState<DiagramCollection[]>(boot.session.collections);
  const [files, setFiles] = useState<WorkspaceFile[]>(boot.session.files);
  const [activeFileId, setActiveFileId] = useState<string>(boot.session.activeFileId);
  const [prefs, setPrefs] = useState<SessionPrefs>(boot.session.prefs);
  const [viewMode, setViewMode] = useState<ViewMode>(boot.session.viewMode);
  const [mobileTab, setMobileTab] = useState<MobileTab>('preview');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [lastCachedAt, setLastCachedAt] = useState<number | null>(
    boot.restoredFromCache ? boot.session.savedAt : null
  );
  const [hasBackup, setHasBackup] = useState<boolean>(() => Boolean(loadSessionBackup()));
  const [guideOpen, setGuideOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<WorkspaceFile | null>(null);
  const [collectionToDelete, setCollectionToDelete] = useState<DiagramCollection | null>(null);
  const [focusLine, setFocusLine] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'info' | 'error' } | null>(null);
  const [linkedFolderName, setLinkedFolderName] = useState<string | null>(null);

  const dirHandleRef = useRef<FsDirectoryHandle | null>(null);
  const fileHandlesRef = useRef<Map<string, FsFileHandle>>(new Map());
  const folderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importJsonInputRef = useRef<HTMLInputElement>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const latestSessionRef = useRef({
    collections,
    files,
    activeFileId,
    viewMode,
    prefs,
  });

  latestSessionRef.current = { collections, files, activeFileId, viewMode, prefs };

  const showNotice = useCallback((text: string, tone: 'ok' | 'info' | 'error' = 'ok') => {
    setNotice({ text, tone });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3200);
  }, []);

  // Capture initial restored session snapshot so Restore can revert back to session start
  useEffect(() => {
    if (boot.restoredFromCache) {
      saveSessionBackup({
        collections: boot.session.collections,
        files: boot.session.files,
        activeFileId: boot.session.activeFileId,
        viewMode: boot.session.viewMode,
        prefs: boot.session.prefs,
        savedAt: boot.session.savedAt,
      });
      setHasBackup(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDrawerOpen]);

  // Sync Tailwind dark class, UI preset surface tokens, and accent variables on <html>
  useEffect(() => {
    applyUiThemeToRoot(prefs.themePreset, prefs.accentColor);
  }, [prefs.themePreset, prefs.accentColor]);

  // Automatically cache full workspace session in browser localStorage
  useEffect(() => {
    const ts = saveWorkspaceSession({
      collections,
      files,
      activeFileId,
      viewMode,
      prefs,
    });
    if (ts) setLastCachedAt(ts);
  }, [collections, files, activeFileId, viewMode, prefs]);

  // Flush synchronously right before closing/hiding browser tab
  useEffect(() => {
    const flush = () => {
      saveWorkspaceSession(latestSessionRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const captureBackupSnapshot = useCallback(() => {
    const saved = saveSessionBackup(latestSessionRef.current);
    if (saved) setHasBackup(true);
  }, []);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) ?? files[0] ?? null,
    [files, activeFileId]
  );

  // Debounced live code for smooth typing on big diagrams
  const [debouncedCode, setDebouncedCode] = useState(activeFile?.content ?? '');
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedCode(activeFile?.content ?? '');
    }, 90);
    return () => window.clearTimeout(t);
  }, [activeFile?.content]);

  const renderResult = useMemo(
    () =>
      renderPlantUml(debouncedCode, {
        themeId: prefs.diagramTheme,
        transparent: prefs.transparentBg,
        padding: 28,
      }),
    [debouncedCode, prefs.diagramTheme, prefs.transparentBg]
  );

  const isDirty = Boolean(activeFile && activeFile.content !== activeFile.savedContent);

  const updateActiveContent = useCallback(
    (next: string) => {
      if (!activeFile) return;
      setFiles((prev) =>
        prev.map((f) =>
          f.id === activeFile.id ? { ...f, content: next, updatedAt: Date.now() } : f
        )
      );
    },
    [activeFile]
  );

  /* -------------------------- File Operations -------------------------- */

  const handleCreateFile = useCallback(
    (targetCollectionId?: string | null) => {
      let idx = 1;
      const existing = new Set(files.map((f) => f.name.toLowerCase()));
      let name = `diagram-${idx}.puml`;
      while (existing.has(name.toLowerCase())) {
        idx++;
        name = `diagram-${idx}.puml`;
      }
      const starter = `@startuml
title New Diagram

actor User
participant Service

User -> Service : Request
Service --> User : Response
@enduml`;

      const resolvedColId =
        targetCollectionId !== undefined ? targetCollectionId : collections[0]?.id ?? null;
      const targetCol = resolvedColId ? collections.find((c) => c.id === resolvedColId) : undefined;

      const newFile: WorkspaceFile = {
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        path: targetCol
          ? `${targetCol.name}/${name}`
          : linkedFolderName
          ? `${linkedFolderName}/${name}`
          : name,
        content: starter,
        savedContent: starter,
        updatedAt: Date.now(),
        source: linkedFolderName ? 'local-folder' : 'workspace',
        collectionId: resolvedColId,
      };
      if (resolvedColId) {
        setCollections((prev) =>
          prev.map((c) => (c.id === resolvedColId ? { ...c, collapsed: false } : c))
        );
      }
      setFiles((prev) => [newFile, ...prev]);
      setActiveFileId(newFile.id);
      setMobileDrawerOpen(false);
      setMobileTab('editor');
      showNotice(`Created "${name}".`, 'ok');
    },
    [collections, files, linkedFolderName, showNotice]
  );

  const handleRestoreSession = useCallback(() => {
    const snapshot = loadSessionBackup() ?? loadWorkspaceSession();
    if (!snapshot) {
      showNotice('No cached session found in browser storage.', 'info');
      return;
    }
    setCollections(snapshot.collections);
    setFiles(snapshot.files);
    setActiveFileId(snapshot.activeFileId);
    setViewMode(snapshot.viewMode);
    setPrefs(snapshot.prefs);
    const active = snapshot.files.find((f) => f.id === snapshot.activeFileId) ?? snapshot.files[0];
    setDebouncedCode(active?.content ?? '');
    setLastCachedAt(snapshot.savedAt);
    showNotice(`Restored session (${formatCacheTime(snapshot.savedAt)}).`, 'ok');
  }, [showNotice]);

  const handleUpdatePrefs = useCallback((patch: Partial<SessionPrefs>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeSplitOrientation = useCallback((next: SplitOrientation) => {
    setPrefs((prev) => ({ ...prev, splitOrientation: next }));
    setViewMode((prev) => (prev === 'split' ? prev : 'split'));
  }, []);

  const handleResetThemeDefaults = useCallback(() => {
    setPrefs((prev) => ({
      ...DEFAULT_SESSION_PREFS,
      sidebarOpen: prev.sidebarOpen,
      pngScale: prev.pngScale,
      transparentBg: prev.transparentBg,
    }));
    showNotice('Theme and editor preferences reset to defaults.', 'info');
  }, [showNotice]);

  const handleClearSavedTabs = useCallback(() => {
    clearBackupStorage();
    const freshCollections = createInitialCollections();
    const freshFiles = createInitialWorkspaceFiles();
    fileHandlesRef.current.clear();
    dirHandleRef.current = null;
    setLinkedFolderName(null);
    setCollections(freshCollections);
    setFiles(freshFiles);
    setActiveFileId(freshFiles[0]?.id ?? '');
    setDebouncedCode(freshFiles[0]?.content ?? '');
    setHasBackup(false);
    setSettingsOpen(false);
    showNotice('Cleared saved tabs. Theme preferences preserved.', 'ok');
  }, [showNotice]);

  const handleResetAll = useCallback(() => {
    clearAllSessionStorage();
    const freshCollections = createInitialCollections();
    const freshFiles = createInitialWorkspaceFiles();
    fileHandlesRef.current.clear();
    dirHandleRef.current = null;
    setLinkedFolderName(null);
    setCollections(freshCollections);
    setFiles(freshFiles);
    setActiveFileId(freshFiles[0]?.id ?? '');
    setDebouncedCode(freshFiles[0]?.content ?? '');
    setViewMode('split');
    setPrefs(DEFAULT_SESSION_PREFS);
    setHasBackup(false);
    setSettingsOpen(false);
    showNotice('Reset all local workspace data and preferences.', 'info');
  }, [showNotice]);

  /* -------------------------- Collection Operations -------------------------- */

  const handleCreateCollection = useCallback(
    (name: string) => {
      const col = createCollection(name, 'workspace');
      setCollections((prev) => [...prev, col]);
      showNotice(`Created collection "${col.name}".`, 'ok');
    },
    [showNotice]
  );

  const handleToggleCollection = useCallback((collectionId: string) => {
    setCollections((prev) =>
      prev.map((c) => (c.id === collectionId ? { ...c, collapsed: !c.collapsed } : c))
    );
  }, []);

  const handleRenameCollection = useCallback(
    (collectionId: string, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      setCollections((prev) =>
        prev.map((c) => (c.id === collectionId ? { ...c, name: clean } : c))
      );
      setFiles((prev) =>
        prev.map((f) =>
          f.collectionId === collectionId ? { ...f, path: `${clean}/${f.name}` } : f
        )
      );
      showNotice(`Renamed collection to "${clean}".`, 'info');
    },
    [showNotice]
  );

  const handleConfirmDeleteCollection = useCallback(() => {
    if (!collectionToDelete) return;
    captureBackupSnapshot();
    const target = collectionToDelete;
    setCollectionToDelete(null);

    const remainingFiles = files.filter((f) => f.collectionId !== target.id);
    setCollections((prev) => prev.filter((c) => c.id !== target.id));
    setFiles(remainingFiles);
    if (!remainingFiles.some((f) => f.id === activeFileId)) {
      setActiveFileId(remainingFiles[0]?.id ?? '');
    }
    showNotice(`Deleted collection "${target.name}".`, 'info');
  }, [activeFileId, captureBackupSnapshot, collectionToDelete, files, showNotice]);

  const handleMoveFile = useCallback(
    (fileId: string, targetCollectionId: string | null) => {
      setFiles((prev) => moveFileToCollection(prev, fileId, targetCollectionId, collections));
      const targetCol = targetCollectionId
        ? collections.find((c) => c.id === targetCollectionId)
        : undefined;
      if (targetCol) {
        setCollections((prev) =>
          prev.map((c) => (c.id === targetCol.id ? { ...c, collapsed: false } : c))
        );
      }
      showNotice(
        targetCol ? `Moved file to "${targetCol.name}".` : 'Moved file to Other.',
        'info'
      );
    },
    [collections, showNotice]
  );

  const handleExportCollection = useCallback(
    (collection: DiagramCollection) => {
      const bundle = buildSingleCollectionBundle(collection, files);
      const filename = downloadCollectionJson(bundle, collection.name);
      showNotice(`Exported collection "${collection.name}": ${filename}`, 'ok');
    },
    [files, showNotice]
  );

  const handleExportAllCollections = useCallback(() => {
    const bundle = buildAllCollectionsBundle(collections, files);
    const filename = downloadCollectionJson(bundle, 'puml-studio-collections');
    showNotice(`Exported ${collections.length} collections: ${filename}`, 'ok');
  }, [collections, files, showNotice]);

  const handleImportCollectionClick = useCallback(() => {
    importJsonInputRef.current?.click();
  }, []);

  const handleImportCollectionFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseCollectionImport(text);
      setCollections((prev) => [...prev, ...imported.collections]);
      setFiles((prev) => [...imported.files, ...prev]);
      if (imported.files[0]) {
        setActiveFileId(imported.files[0].id);
      }
      showNotice(
        `Imported ${imported.collections.length} ${imported.collections.length === 1 ? 'collection' : 'collections'} (${imported.files.length} ${imported.files.length === 1 ? 'file' : 'files'}).`,
        'ok'
      );
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Failed to import collection JSON file.',
        'error'
      );
    }
  };

  const handleRenameFile = useCallback(
    (id: string, rawName: string) => {
      const safeName = ensurePumlExtension(rawName);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === id
            ? {
                ...f,
                name: safeName,
                path: linkedFolderName ? `${linkedFolderName}/${safeName}` : safeName,
                updatedAt: Date.now(),
              }
            : f
        )
      );
      showNotice(`Renamed file to "${safeName}".`, 'info');
    },
    [linkedFolderName, showNotice]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!fileToDelete) return;
    captureBackupSnapshot();
    const target = fileToDelete;
    setFileToDelete(null);

    if (dirHandleRef.current && target.source === 'local-folder') {
      try {
        await dirHandleRef.current.removeEntry(target.name);
      } catch {
        // File might not exist yet on disk
      }
    }
    fileHandlesRef.current.delete(target.id);

    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== target.id);
      if (activeFileId === target.id) {
        setActiveFileId(next[0]?.id ?? '');
      }
      return next;
    });
    showNotice(`Deleted "${target.name}".`, 'info');
  }, [activeFileId, captureBackupSnapshot, fileToDelete, showNotice]);

  const handleSave = useCallback(async () => {
    if (!activeFile) return;

    const existingHandle = fileHandlesRef.current.get(activeFile.id);
    if (existingHandle) {
      try {
        await writeToFileHandle(existingHandle, activeFile.content);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === activeFile.id ? { ...f, savedContent: f.content, updatedAt: Date.now() } : f
          )
        );
        showNotice(`Saved directly to "${activeFile.name}".`, 'ok');
        return;
      } catch {
        showNotice('Write permission denied; saving via download.', 'info');
      }
    }

    // If linked to a directory handle, create file inside that directory
    if (dirHandleRef.current) {
      try {
        const handle = await dirHandleRef.current.getFileHandle(ensurePumlExtension(activeFile.name), {
          create: true,
        });
        await writeToFileHandle(handle, activeFile.content);
        fileHandlesRef.current.set(activeFile.id, handle);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === activeFile.id
              ? { ...f, name: handle.name, savedContent: f.content, source: 'local-folder' }
              : f
          )
        );
        showNotice(`Saved to folder "${linkedFolderName}/${handle.name}".`, 'ok');
        return;
      } catch {
        // Fallback below
      }
    }

    // Update local workspace savedContent + trigger download to local disk
    setFiles((prev) =>
      prev.map((f) =>
        f.id === activeFile.id ? { ...f, savedContent: f.content, updatedAt: Date.now() } : f
      )
    );
    const savedName = downloadPumlFile(activeFile.name, activeFile.content);
    showNotice(`Saved & downloaded "${savedName}".`, 'ok');
  }, [activeFile, linkedFolderName, showNotice]);

  const handleSaveAs = useCallback(async () => {
    if (!activeFile) return;
    const res = await saveAsLocalFile(activeFile.name, activeFile.content);
    if (!res.saved) return;
    if (res.handle) {
      fileHandlesRef.current.set(activeFile.id, res.handle);
    }
    setFiles((prev) =>
      prev.map((f) =>
        f.id === activeFile.id
          ? { ...f, name: res.name, savedContent: f.content, updatedAt: Date.now() }
          : f
      )
    );
    showNotice(
      res.method === 'fs-api'
        ? `Saved as "${res.name}" on disk.`
        : `Downloaded "${res.name}" to your device.`,
      'ok'
    );
  }, [activeFile, showNotice]);

  const handleOpenFolder = useCallback(async () => {
    if (supportsDirectoryPicker()) {
      const res = await openLocalDirectoryViaPicker();
      if (res === 'cancelled') return;
      if (res !== 'blocked') {
        dirHandleRef.current = res.directoryHandle;
        fileHandlesRef.current = res.fileHandles;
        setLinkedFolderName(res.folderName);
        const folderCol = createCollection(res.folderName, 'local-folder');
        setCollections((prev) => [folderCol, ...prev]);
        const tagged = res.files.map((f) => ({ ...f, collectionId: folderCol.id }));
        if (tagged.length > 0) {
          setFiles((prev) => [...tagged, ...prev]);
          setActiveFileId(tagged[0].id);
          showNotice(`Loaded folder "${res.folderName}" (${tagged.length} ${tagged.length === 1 ? 'file' : 'files'}).`, 'ok');
        } else {
          showNotice(`Folder "${res.folderName}" has no .puml files yet.`, 'info');
        }
        return;
      }
    }
    // Graceful fallback using hidden webkitdirectory input
    folderInputRef.current?.click();
  }, [showNotice]);

  const handleFolderFallbackChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []).filter((f) => isPlantUmlFilename(f.name));
    e.target.value = '';
    if (list.length === 0) {
      showNotice('No .puml / .plantuml / .pu / .txt files found in the folder.', 'info');
      return;
    }
    const loaded: WorkspaceFile[] = [];
    let folderName = 'Local Folder';
    for (const f of list) {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (rel.includes('/')) folderName = rel.split('/')[0];
      const content = await f.text();
      loaded.push({
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: f.name,
        path: rel,
        content,
        savedContent: content,
        updatedAt: f.lastModified || Date.now(),
        source: 'local-file',
      });
    }
    loaded.sort((a, b) => a.name.localeCompare(b.name));
    const folderCol = createCollection(folderName, 'local-folder');
    const tagged = loaded.map((f) => ({ ...f, collectionId: folderCol.id }));
    dirHandleRef.current = null;
    setLinkedFolderName(folderName);
    setCollections((prev) => [folderCol, ...prev]);
    setFiles((prev) => [...tagged, ...prev]);
    setActiveFileId(tagged[0].id);
    showNotice(`Loaded ${tagged.length} ${tagged.length === 1 ? 'file' : 'files'} into collection "${folderName}".`, 'ok');
  };

  const handleOpenFiles = useCallback(async () => {
    if (supportsOpenFilePicker()) {
      const res = await openLocalFilesViaPicker();
      if (res === 'cancelled') return;
      if (res !== 'blocked') {
        const targetColId = collections[0]?.id ?? null;
        const tagged = res.files.map((f) => ({ ...f, collectionId: targetColId }));
        res.fileHandles.forEach((h, id) => fileHandlesRef.current.set(id, h));
        setFiles((prev) => [...tagged, ...prev]);
        if (tagged[0]) setActiveFileId(tagged[0].id);
        showNotice(`Opened ${tagged.length} ${tagged.length === 1 ? 'file' : 'files'}.`, 'ok');
        return;
      }
    }
    fileInputRef.current?.click();
  }, [collections, showNotice]);

  const handleFilesFallbackChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (list.length === 0) return;
    const targetColId = collections[0]?.id ?? null;
    const loaded: WorkspaceFile[] = [];
    for (const f of list) {
      const content = await f.text();
      loaded.push({
        id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: f.name,
        path: f.name,
        content,
        savedContent: content,
        updatedAt: f.lastModified || Date.now(),
        source: 'local-file',
        collectionId: targetColId,
      });
    }
    setFiles((prev) => [...loaded, ...prev]);
    setActiveFileId(loaded[0].id);
    showNotice(`Loaded ${loaded.length} ${loaded.length === 1 ? 'file' : 'files'} into workspace.`, 'ok');
  };

  const handleRefreshFolder = useCallback(async () => {
    if (!dirHandleRef.current) return;
    try {
      const res = await readFilesFromDirectory(dirHandleRef.current);
      fileHandlesRef.current = res.fileHandles;
      setFiles(res.files);
      if (res.files.length > 0 && !res.files.some((f) => f.id === activeFileId)) {
        setActiveFileId(res.files[0].id);
      }
      showNotice(`Refreshed folder "${res.folderName}" (${res.files.length} ${res.files.length === 1 ? 'file' : 'files'}).`, 'info');
    } catch {
      showNotice('Failed to reload local folder.', 'error');
    }
  }, [activeFileId, showNotice]);

  /* -------------------------- Template & Export -------------------------- */

  const handleApplyTemplate = useCallback(
    (tpl: DiagramTemplate) => {
      captureBackupSnapshot();
      if (!activeFile) {
        const created: WorkspaceFile = {
          id: `tpl-${Date.now()}`,
          name: tpl.filename,
          path: tpl.filename,
          content: tpl.code,
          savedContent: tpl.code,
          updatedAt: Date.now(),
          source: 'workspace',
          collectionId: collections[0]?.id ?? null,
        };
        setFiles([created]);
        setActiveFileId(created.id);
      } else {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === activeFile.id ? { ...f, content: tpl.code, updatedAt: Date.now() } : f
          )
        );
      }
      setDebouncedCode(tpl.code);
      setMobileDrawerOpen(false);
      showNotice(`Loaded template "${tpl.name}".`, 'info');
    },
    [activeFile, captureBackupSnapshot, collections, showNotice]
  );

  const handleOpenSample = useCallback(
    (tpl: DiagramTemplate) => {
      captureBackupSnapshot();
      const existing = files.find(
        (f) => f.name.toLowerCase() === tpl.filename.toLowerCase()
      );
      if (existing) {
        setActiveFileId(existing.id);
        setDebouncedCode(existing.content);
        if (existing.collectionId) {
          setCollections((prev) =>
            prev.map((c) => (c.id === existing.collectionId ? { ...c, collapsed: false } : c))
          );
        }
        setMobileDrawerOpen(false);
        showNotice(`Opened "${existing.name}".`, 'info');
        return;
      }

      const targetColId = collections[0]?.id ?? null;
      const targetCol = targetColId ? collections.find((c) => c.id === targetColId) : undefined;
      const sampleFile: WorkspaceFile = {
        id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: tpl.filename,
        path: targetCol ? `${targetCol.name}/${tpl.filename}` : tpl.filename,
        content: tpl.code,
        savedContent: tpl.code,
        updatedAt: Date.now(),
        source: 'workspace',
        collectionId: targetColId,
      };
      if (targetColId) {
        setCollections((prev) =>
          prev.map((c) => (c.id === targetColId ? { ...c, collapsed: false } : c))
        );
      }
      setFiles((prev) => [...prev, sampleFile]);
      setActiveFileId(sampleFile.id);
      setDebouncedCode(tpl.code);
      setMobileDrawerOpen(false);
      showNotice(`Added sample "${tpl.filename}".`, 'ok');
    },
    [captureBackupSnapshot, collections, files, showNotice]
  );

  const handleExportSvg = useCallback(() => {
    const base = activeFile?.name ?? 'diagram';
    const filename = exportSvgFile(renderResult.svg, base);
    showNotice(`Exported SVG: ${filename}`, 'ok');
  }, [activeFile, renderResult.svg, showNotice]);

  const handleExportPng = useCallback(async () => {
    const base = activeFile?.name ?? 'diagram';
    const themeBg = prefs.transparentBg ? null : DIAGRAM_THEMES[prefs.diagramTheme].background;
    try {
      const filename = await exportPngFile({
        svgMarkup: renderResult.svg,
        width: renderResult.width,
        height: renderResult.height,
        baseName: base,
        scale: prefs.pngScale,
        backgroundColor: themeBg,
      });
      showNotice(`Exported PNG (${prefs.pngScale}x): ${filename}`, 'ok');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to export PNG.', 'error');
    }
  }, [activeFile, prefs.diagramTheme, prefs.pngScale, prefs.transparentBg, renderResult, showNotice]);

  const isDarkUi = prefs.uiTheme === 'dark';

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Hidden Fallback File Inputs */}
      <input
        ref={folderInputRef}
        type="file"
        webkitdirectory=""
        multiple
        onChange={handleFolderFallbackChange}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".puml,.plantuml,.pu,.txt"
        multiple
        onChange={handleFilesFallbackChange}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />
      <input
        ref={importJsonInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportCollectionFile}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />

      {/* Top Bar — 3 Clean Zones */}
      <header className="shrink-0 h-[52px] px-3 sm:px-4 flex items-center justify-between gap-3 sm:gap-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {/* Zone 1: Drawer Toggle + Brand Wordmark */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="md:hidden p-1.5 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Open collections drawer"
            title="Collections"
          >
            <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
          </button>
          {!prefs.sidebarOpen && (
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, sidebarOpen: true }))}
              className="hidden md:inline-flex p-1.5 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Expand collections sidebar"
              title="Expand collections"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <a
            href="#top"
            onClick={(e) => e.preventDefault()}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            PUML Studio
          </a>
        </div>

        {/* Zone 2: Minimal Workspace View Nav */}
        <nav
          aria-label="Workspace layout"
          className="hidden md:flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80"
        >
          {(['split', 'editor', 'preview'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === mode
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {mode === 'split' ? 'Split' : mode === 'editor' ? 'Editor' : 'Preview'}
            </button>
          ))}
        </nav>

        {/* Zone 3: Primary Export Action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline -mr-0.5">Export</span>
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImageDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline -mr-0.5">Export</span>
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors shrink-0 cursor-pointer"
            aria-label="Open settings"
            title="Settings"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Workspace Action Toolbar */}
      <div className="shrink-0 min-h-[44px] px-3 py-1.5 flex items-center justify-between gap-3 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
        {/* Left: Local Directory IO */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenFolder}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            Load Folder
          </button>
          <button
            type="button"
            onClick={handleOpenFiles}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Load File
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!activeFile}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            Save{isDirty ? ' *' : ''}
          </button>
          <button
            type="button"
            onClick={handleSaveAs}
            disabled={!activeFile}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            Save As
          </button>

          {activeFile && (
            <>
              <span aria-hidden="true" className="hidden lg:block h-4 w-px bg-slate-200 dark:bg-slate-800 mx-1" />
              <span className="hidden lg:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                {activeFile.name}
              </span>
            </>
          )}
        </div>

        {/* Right: Template, PNG Scale, Guide, About, UI Mode */}
        <div className="flex items-center gap-2 shrink-0">
          <label className="sr-only" htmlFor="template-select">
            Select diagram template
          </label>
          <select
            id="template-select"
            value=""
            onChange={(e) => {
              const tpl = DIAGRAM_TEMPLATES.find((t) => t.id === e.target.value);
              if (tpl) handleApplyTemplate(tpl);
            }}
            className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="" disabled>
              Templates...
            </option>
            {DIAGRAM_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="png-scale-select">
            PNG export scale
          </label>
          <select
            id="png-scale-select"
            value={prefs.pngScale}
            onChange={(e) =>
              setPrefs((p) => ({ ...p, pngScale: Number(e.target.value) as 1 | 2 | 3 }))
            }
            className="px-2 py-1 text-xs font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
            title="PNG export resolution scale"
          >
            <option value={1}>PNG 1x</option>
            <option value={2}>PNG 2x</option>
            <option value={3}>PNG 3x</option>
          </select>

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            Guide
          </button>

          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="About PUML Studio"
          >
            <Info className="w-3.5 h-3.5" aria-hidden="true" />
            About
          </button>

          <button
            type="button"
            onClick={() =>
              setPrefs((p) => {
                const current = getUiThemePreset(p.themePreset);
                const nextMode = current.mode === 'dark' ? 'light' : 'dark';
                return {
                  ...p,
                  uiTheme: nextMode,
                  themePreset: nextMode === 'dark' ? 'obsidian' : 'paper',
                };
              })
            }
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={isDarkUi ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDarkUi ? 'Light mode' : 'Dark mode'}
          >
            {isDarkUi ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Tab Switcher (Editor / Preview) */}
      <div className="md:hidden shrink-0 grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {(['editor', 'preview'] as MobileTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setMobileTab(tab)}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              mobileTab === tab
                ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            {tab === 'editor' ? 'Editor' : 'Preview'}
          </button>
        ))}
      </div>

      {/* Main Workbench */}
      <main className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Desktop Collapsible Collections Sidebar */}
        {prefs.sidebarOpen && (
          <div className="hidden md:flex w-[272px] shrink-0 h-full">
            <FileSidebar
              collections={collections}
              files={files}
              activeFileId={activeFile?.id ?? ''}
              lastCachedAt={lastCachedAt}
              canRestore={hasBackup || lastCachedAt !== null}
              onCollapse={() => setPrefs((p) => ({ ...p, sidebarOpen: false }))}
              onSelectFile={setActiveFileId}
              onCreateFile={handleCreateFile}
              onRenameFile={handleRenameFile}
              onRequestDeleteFile={setFileToDelete}
              onMoveFileToCollection={handleMoveFile}
              onCreateCollection={handleCreateCollection}
              onToggleCollection={handleToggleCollection}
              onRenameCollection={handleRenameCollection}
              onRequestDeleteCollection={setCollectionToDelete}
              onExportCollection={handleExportCollection}
              onExportAllCollections={handleExportAllCollections}
              onImportCollection={handleImportCollectionClick}
              onRestoreSession={handleRestoreSession}
              onOpenSample={handleOpenSample}
            />
          </div>
        )}

        {/* Mobile Slide-Over Collections Drawer with Blurred Backdrop */}
        {mobileDrawerOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <div className="w-[290px] max-w-[82vw] h-full shadow-2xl">
              <FileSidebar
                collections={collections}
                files={files}
                activeFileId={activeFile?.id ?? ''}
                lastCachedAt={lastCachedAt}
                canRestore={hasBackup || lastCachedAt !== null}
                onCollapse={() => setMobileDrawerOpen(false)}
                onSelectFile={(id) => {
                  setActiveFileId(id);
                  setMobileDrawerOpen(false);
                }}
                onCreateFile={handleCreateFile}
                onRenameFile={handleRenameFile}
                onRequestDeleteFile={setFileToDelete}
                onMoveFileToCollection={handleMoveFile}
                onCreateCollection={handleCreateCollection}
                onToggleCollection={handleToggleCollection}
                onRenameCollection={handleRenameCollection}
                onRequestDeleteCollection={setCollectionToDelete}
                onExportCollection={handleExportCollection}
                onExportAllCollections={handleExportAllCollections}
                onImportCollection={handleImportCollectionClick}
                onRestoreSession={() => {
                  handleRestoreSession();
                  setMobileDrawerOpen(false);
                }}
                onOpenSample={handleOpenSample}
              />
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="flex-1 bg-slate-950/25 backdrop-blur-[2px] cursor-pointer"
              aria-label="Close collections drawer"
            />
          </div>
        )}

        {/* Editor + Preview Split Area (Desktop: left/right or top/bottom) */}
        <div
          data-testid="workbench-split"
          data-orientation={prefs.splitOrientation}
          className={`flex-1 min-w-0 min-h-0 flex ${
            prefs.splitOrientation === 'vertical' ? 'md:flex-col' : 'md:flex-row'
          } flex-row overflow-hidden`}
        >
          {/* Editor Pane */}
          <section
            aria-label="PlantUML code editor"
            className={`${
              mobileTab === 'editor' ? 'flex flex-1' : 'hidden'
            } ${
              viewMode === 'preview'
                ? 'md:hidden'
                : viewMode === 'editor'
                ? 'md:flex md:flex-1 md:h-full md:w-full'
                : prefs.splitOrientation === 'vertical'
                ? 'md:flex md:flex-none md:w-full md:h-[46%] md:border-r-0 md:border-b'
                : 'md:flex md:flex-none md:h-full md:w-[40%] lg:w-[39%] xl:w-[41%] md:border-b-0 md:border-r'
            } flex-col min-w-0 min-h-0 border-slate-200 dark:border-slate-800`}
          >
            {activeFile ? (
              <CodeEditor
                value={activeFile.content}
                onChange={updateActiveContent}
                onSave={handleSave}
                diagnostics={renderResult.diagnostics}
                focusLine={focusLine}
                onFocusLineHandled={() => setFocusLine(null)}
                fontSize={prefs.editorFontSize}
                lineHeight={prefs.editorLineHeight}
                wordWrap={prefs.wordWrap}
                showLineNumbers={prefs.showLineNumbers}
                tabSize={prefs.tabSize}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-white dark:bg-slate-900">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  No active file
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Create a new file or load a .puml file from your local directory.
                </p>
                <button
                  type="button"
                  onClick={() => handleCreateFile()}
                  className="mt-4 px-4 py-2 text-xs font-semibold rounded-md bg-teal-700 hover:bg-teal-800 text-white transition-colors cursor-pointer"
                >
                  Create New File
                </button>
              </div>
            )}
          </section>

          {/* Preview Pane */}
          <section
            aria-label="SVG diagram preview"
            className={`${
              mobileTab === 'preview' ? 'flex flex-1' : 'hidden'
            } ${
              viewMode === 'editor' ? 'md:hidden' : 'md:flex md:flex-1'
            } flex-col min-w-0 min-h-0`}
          >
            <PreviewCanvas
              result={renderResult}
              showGrid={prefs.showGrid}
              onToggleGrid={() => setPrefs((p) => ({ ...p, showGrid: !p.showGrid }))}
              transparentBg={prefs.transparentBg}
              onToggleTransparentBg={() =>
                setPrefs((p) => ({ ...p, transparentBg: !p.transparentBg }))
              }
              onJumpToLine={(line) => {
                setFocusLine(line);
                if (viewMode === 'preview') setViewMode('split');
                setMobileTab('editor');
              }}
              isDarkUi={isDarkUi}
              splitOrientation={prefs.splitOrientation}
              onChangeSplitOrientation={handleChangeSplitOrientation}
            />
          </section>
        </div>
      </main>

      {/* Non-blocking Action Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-12 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-md text-xs font-medium shadow-lg border transition-opacity ${
            notice.tone === 'error'
              ? 'bg-rose-900 text-rose-50 border-rose-700'
              : notice.tone === 'info'
              ? 'bg-slate-900 text-slate-50 border-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-300'
              : 'bg-teal-900 text-teal-50 border-teal-700'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Modals */}
      <SyntaxGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onUseTemplate={handleApplyTemplate}
      />
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <SettingsModal
        open={settingsOpen}
        prefs={prefs}
        fileCount={files.length}
        collectionCount={collections.length}
        onClose={() => setSettingsOpen(false)}
        onUpdatePrefs={handleUpdatePrefs}
        onResetThemeDefaults={handleResetThemeDefaults}
        onClearSavedTabs={handleClearSavedTabs}
        onResetAll={handleResetAll}
      />
      <ConfirmModal
        open={Boolean(fileToDelete)}
        title="Delete diagram file?"
        message={
          fileToDelete
            ? fileToDelete.source === 'local-folder'
              ? `"${fileToDelete.name}" will be removed from local folder "${linkedFolderName}" and from this list.`
              : `"${fileToDelete.name}" will be removed from your browser's local workspace.`
            : ''
        }
        confirmLabel="Delete"
        danger
        onConfirm={handleConfirmDelete}
        onCancel={() => setFileToDelete(null)}
      />
      <ConfirmModal
        open={Boolean(collectionToDelete)}
        title="Delete collection?"
        message={
          collectionToDelete
            ? `Collection "${collectionToDelete.name}" and its ${
                files.filter((f) => f.collectionId === collectionToDelete.id).length
              } files will be removed from your local workspace. Export it as JSON first if you still need a backup.`
            : ''
        }
        confirmLabel="Delete Collection"
        danger
        onConfirm={handleConfirmDeleteCollection}
        onCancel={() => setCollectionToDelete(null)}
      />
    </div>
  );
}
