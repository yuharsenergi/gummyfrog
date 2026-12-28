import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FolderPlus,
  History,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DiagramCollection, WorkspaceFile } from '../types/plantuml';
import { DIAGRAM_TEMPLATES, type DiagramTemplate } from '../utils/plantumlTemplates';
import { formatCacheTime, getDiagramTypeTag } from '../utils/sessionStorage';

interface FileSidebarProps {
  collections: DiagramCollection[];
  files: WorkspaceFile[];
  activeFileId: string;
  lastCachedAt: number | null;
  canRestore: boolean;
  onCollapse: () => void;
  onSelectFile: (id: string) => void;
  onCreateFile: (collectionId?: string | null) => void;
  onRenameFile: (id: string, newName: string) => void;
  onRequestDeleteFile: (file: WorkspaceFile) => void;
  onMoveFileToCollection: (fileId: string, collectionId: string | null) => void;
  onCreateCollection: (name: string) => void;
  onToggleCollection: (collectionId: string) => void;
  onRenameCollection: (collectionId: string, newName: string) => void;
  onRequestDeleteCollection: (collection: DiagramCollection) => void;
  onExportCollection: (collection: DiagramCollection) => void;
  onExportAllCollections: () => void;
  onImportCollection: () => void;
  onRestoreSession: () => void;
  onOpenSample: (tpl: DiagramTemplate) => void;
}

export function FileSidebar({
  collections,
  files,
  activeFileId,
  lastCachedAt,
  canRestore,
  onCollapse,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onRequestDeleteFile,
  onMoveFileToCollection,
  onCreateCollection,
  onToggleCollection,
  onRenameCollection,
  onRequestDeleteCollection,
  onExportCollection,
  onExportAllCollections,
  onImportCollection,
  onRestoreSession,
  onOpenSample,
}: FileSidebarProps) {
  const [search, setSearch] = useState('');
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [draftFileName, setDraftFileName] = useState('');
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [draftColName, setDraftColName] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  const normalizedQuery = search.trim().toLowerCase();

  const matchesFile = (f: WorkspaceFile) => {
    if (!normalizedQuery) return true;
    return (
      f.name.toLowerCase().includes(normalizedQuery) ||
      f.content.toLowerCase().includes(normalizedQuery)
    );
  };

  const filesByCollection = useMemo(() => {
    const map = new Map<string, WorkspaceFile[]>();
    collections.forEach((c) => map.set(c.id, []));
    const ungrouped: WorkspaceFile[] = [];

    for (const f of files) {
      if (!matchesFile(f)) continue;
      if (f.collectionId && map.has(f.collectionId)) {
        map.get(f.collectionId)!.push(f);
      } else {
        ungrouped.push(f);
      }
    }
    return { map, ungrouped };
  }, [collections, files, normalizedQuery]);

  const visibleCollections = useMemo(() => {
    if (!normalizedQuery) return collections;
    return collections.filter(
      (c) =>
        c.name.toLowerCase().includes(normalizedQuery) ||
        (filesByCollection.map.get(c.id)?.length ?? 0) > 0
    );
  }, [collections, filesByCollection, normalizedQuery]);

  const visibleSamples = useMemo(() => {
    if (!normalizedQuery) return DIAGRAM_TEMPLATES;
    return DIAGRAM_TEMPLATES.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(normalizedQuery) ||
        tpl.description.toLowerCase().includes(normalizedQuery) ||
        tpl.filename.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const commitFileRename = () => {
    if (editingFileId && draftFileName.trim()) {
      onRenameFile(editingFileId, draftFileName.trim());
    }
    setEditingFileId(null);
    setDraftFileName('');
  };

  const commitColRename = () => {
    if (editingColId && draftColName.trim()) {
      onRenameCollection(editingColId, draftColName.trim());
    }
    setEditingColId(null);
    setDraftColName('');
  };

  const commitCreateCol = () => {
    const trimmed = newColName.trim();
    if (trimmed) {
      onCreateCollection(trimmed);
    }
    setNewColName('');
    setCreatingCol(false);
  };

  const handleDropOnCollection = (e: React.DragEvent, targetColId: string | null) => {
    e.preventDefault();
    setDragOverColId(null);
    const fileId = e.dataTransfer.getData('text/plain');
    if (fileId) {
      onMoveFileToCollection(fileId, targetColId);
    }
  };

  const renderFileRow = (file: WorkspaceFile) => {
    const isActive = file.id === activeFileId;
    const isDirty = file.content !== file.savedContent;
    const tag = getDiagramTypeTag(file.content);

    return (
      <div
        key={file.id}
        draggable={editingFileId !== file.id}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', file.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg transition-colors ${
          isActive
            ? 'bg-sky-50/90 dark:bg-teal-950/60 text-slate-900 dark:text-slate-100'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
        }`}
      >
        <span
          className={`w-8 shrink-0 font-mono text-[10px] font-bold tracking-tight uppercase ${tag.className}`}
          aria-hidden="true"
        >
          {tag.label}
        </span>

        {editingFileId === file.id ? (
          <input
            type="text"
            value={draftFileName}
            onChange={(e) => setDraftFileName(e.target.value)}
            onBlur={commitFileRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitFileRename();
              if (e.key === 'Escape') {
                setEditingFileId(null);
                setDraftFileName('');
              }
            }}
            aria-label={`Rename ${file.name}`}
            autoFocus
            className="flex-1 min-w-0 px-1.5 py-0.5 font-mono text-xs rounded border border-teal-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => onSelectFile(file.id)}
            onDoubleClick={() => {
              setEditingFileId(file.id);
              setDraftFileName(file.name);
            }}
            className="flex-1 min-w-0 text-left font-mono text-[12.5px] font-medium truncate cursor-pointer"
            title={`${file.path} (double-click to rename)`}
          >
            {file.name}
          </button>
        )}

        {editingFileId !== file.id && (
          <div className="flex items-center gap-1 shrink-0">
            {isDirty && (
              <span
                className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                title="Unsaved changes"
                aria-label="Unsaved changes"
              />
            )}
            <button
              type="button"
              onClick={() => {
                setEditingFileId(file.id);
                setDraftFileName(file.name);
              }}
              className="hidden group-hover:inline-flex group-focus-within:inline-flex p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 cursor-pointer"
              aria-label={`Rename ${file.name}`}
              title="Rename"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRequestDeleteFile(file)}
              className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
              aria-label={`Delete ${file.name}`}
              title="Delete diagram"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="Collections sidebar"
      className="w-full h-full min-h-0 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800"
    >
      {/* Header Row: COLLECTIONS + New Collection + Collapse */}
      <div className="shrink-0 h-12 px-3.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-[11px] font-semibold tracking-[0.08em] uppercase text-slate-500 dark:text-slate-400 truncate">
          Collections
        </h2>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCreatingCol(true)}
            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="New collection"
            title="New collection"
          >
            <FolderPlus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Collapse collections"
            title="Collapse collections"
          >
            <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Inline New Collection Input */}
      {creatingCol && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitCreateCol();
          }}
          className="shrink-0 px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-sky-50/50 dark:bg-teal-950/20 flex items-center gap-1.5"
        >
          <input
            type="text"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setNewColName('');
                setCreatingCol(false);
              }
            }}
            placeholder="Collection name..."
            aria-label="New collection name"
            autoFocus
            className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-md border border-teal-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            className="px-2.5 py-1 text-xs font-medium rounded-md bg-teal-700 hover:bg-teal-800 text-white shrink-0 cursor-pointer"
          >
            Add
          </button>
        </form>
      )}

      {/* Filter Input */}
      <div className="shrink-0 px-3 py-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter diagrams..."
            aria-label="Filter diagrams and collections"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none transition-colors"
          />
        </div>
      </div>

      {/* Scrollable Sections List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 space-y-4">
        {/* User Collections */}
        {visibleCollections.map((col) => {
          const colFiles = filesByCollection.map.get(col.id) ?? [];
          const isExpanded = normalizedQuery ? true : !col.collapsed;
          const isDropTarget = dragOverColId === col.id;

          return (
            <section
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverColId(col.id);
              }}
              onDragLeave={() => {
                if (dragOverColId === col.id) setDragOverColId(null);
              }}
              onDrop={(e) => handleDropOnCollection(e, col.id)}
              className={`rounded-lg transition-colors ${
                isDropTarget ? 'ring-1 ring-teal-500 bg-teal-50/30 dark:bg-teal-950/20' : ''
              }`}
            >
              <div className="group flex items-center justify-between gap-1 px-1.5 py-1">
                {editingColId === col.id ? (
                  <input
                    type="text"
                    value={draftColName}
                    onChange={(e) => setDraftColName(e.target.value)}
                    onBlur={commitColRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitColRename();
                      if (e.key === 'Escape') {
                        setEditingColId(null);
                        setDraftColName('');
                      }
                    }}
                    aria-label={`Rename collection ${col.name}`}
                    autoFocus
                    className="flex-1 min-w-0 px-1.5 py-0.5 text-xs font-medium rounded border border-teal-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleCollection(col.id)}
                    aria-expanded={isExpanded}
                    className="flex-1 min-w-0 flex items-center gap-1 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{col.name}</span>
                    <span className="text-slate-400 dark:text-slate-500 font-normal tabular-nums shrink-0">
                      ({colFiles.length})
                    </span>
                  </button>
                )}

                {editingColId !== col.id && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onExportCollection(col)}
                      className="hidden group-hover:inline-flex group-focus-within:inline-flex p-1 rounded text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label={`Export collection ${col.name}`}
                      title="Export collection JSON"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingColId(col.id);
                        setDraftColName(col.name);
                      }}
                      className="hidden group-hover:inline-flex group-focus-within:inline-flex p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label={`Rename collection ${col.name}`}
                      title="Rename collection"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteCollection(col)}
                      className="hidden group-hover:inline-flex group-focus-within:inline-flex p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                      aria-label={`Delete collection ${col.name}`}
                      title="Delete collection"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreateFile(col.id)}
                      className="p-1 rounded text-slate-500 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label={`Add diagram to ${col.name}`}
                      title="New diagram"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {isExpanded && (
                <div className="mt-1 space-y-0.5">
                  {colFiles.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">
                      Empty ·{' '}
                      <button
                        type="button"
                        onClick={() => onCreateFile(col.id)}
                        className="underline hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                      >
                        add diagram
                      </button>
                    </div>
                  ) : (
                    colFiles.map(renderFileRow)
                  )}
                </div>
              )}
            </section>
          );
        })}

        {/* Ungrouped Files */}
        {filesByCollection.ungrouped.length > 0 && (
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverColId('__ungrouped__');
            }}
            onDragLeave={() => {
              if (dragOverColId === '__ungrouped__') setDragOverColId(null);
            }}
            onDrop={(e) => handleDropOnCollection(e, null)}
            className={`rounded-lg transition-colors ${
              dragOverColId === '__ungrouped__'
                ? 'ring-1 ring-teal-500 bg-teal-50/30 dark:bg-teal-950/20'
                : ''
            }`}
          >
            <div className="flex items-center justify-between px-1.5 py-1">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Other{' '}
                <span className="text-slate-400 dark:text-slate-500 font-normal tabular-nums">
                  ({filesByCollection.ungrouped.length})
                </span>
              </span>
            </div>
            <div className="mt-1 space-y-0.5">
              {filesByCollection.ungrouped.map(renderFileRow)}
            </div>
          </section>
        )}

        {visibleCollections.length === 0 &&
          filesByCollection.ungrouped.length === 0 &&
          visibleSamples.length === 0 && (
            <div className="px-3 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              <p className="font-medium text-slate-700 dark:text-slate-300">No matching diagrams</p>
              <p className="mt-1">Try a different keyword or add a new diagram.</p>
            </div>
          )}

        {/* Samples Section (mirrors reference screenshot) */}
        {visibleSamples.length > 0 && (
          <section className="pt-1">
            <button
              type="button"
              onClick={() => setSamplesOpen((o) => !o)}
              aria-expanded={normalizedQuery ? true : samplesOpen}
              className="w-full px-1.5 py-1 flex items-center gap-1 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              {normalizedQuery || samplesOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              )}
              <span>Samples</span>
              <span className="text-slate-400 dark:text-slate-500 font-normal tabular-nums">
                ({visibleSamples.length})
              </span>
            </button>

            {(normalizedQuery || samplesOpen) && (
              <div className="mt-1 space-y-0.5">
                {visibleSamples.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onOpenSample(tpl)}
                    title={tpl.description}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12.5px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <FileCode2
                      className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{tpl.name}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Sticky Footer: Import / Export + Cached HH:mm / Restore */}
      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 pt-2.5 pb-3 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onImportCollection}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-600/50 hover:text-teal-700 dark:hover:text-teal-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Import collections from JSON"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Import
          </button>
          <button
            type="button"
            onClick={onExportAllCollections}
            disabled={files.length === 0}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-600/50 hover:text-teal-700 dark:hover:text-teal-300 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Export all collections to JSON"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Export
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs px-0.5">
          <span className="text-slate-500 dark:text-slate-400 tabular-nums truncate">
            Cached · {formatCacheTime(lastCachedAt)}
          </span>
          <button
            type="button"
            onClick={onRestoreSession}
            disabled={!canRestore}
            className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-40 disabled:no-underline whitespace-nowrap shrink-0 cursor-pointer"
            title="Restore previous cached session"
          >
            <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Restore
          </button>
        </div>
      </div>
    </aside>
  );
}
