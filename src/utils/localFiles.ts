import type { WorkspaceFile } from '../types/plantuml';
import { triggerBlobDownload } from './exportDiagram';

export const ALLOWED_EXTENSIONS = ['.puml', '.plantuml', '.pu', '.txt'];

export function isPlantUmlFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function ensurePumlExtension(name: string): string {
  const trimmed = name.trim() || 'diagram.puml';
  if (isPlantUmlFilename(trimmed)) return trimmed;
  return `${trimmed}.puml`;
}

// Minimal TypeScript interfaces for the browser File System Access API
export interface FsFileWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FsFileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsFileWritable>;
}

export interface FsDirectoryHandle {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<FsFileHandle | FsDirectoryHandle>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FsFileHandle>;
  removeEntry: (name: string) => Promise<void>;
}

interface WindowWithFsApi extends Window {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FsDirectoryHandle>;
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FsFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FsFileHandle>;
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithFsApi).showDirectoryPicker === 'function';
}

export function supportsOpenFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithFsApi).showOpenFilePicker === 'function';
}

export function supportsSaveFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithFsApi).showSaveFilePicker === 'function';
}

export interface OpenedDirectoryResult {
  folderName: string;
  directoryHandle: FsDirectoryHandle;
  files: WorkspaceFile[];
  fileHandles: Map<string, FsFileHandle>;
}

export async function openLocalDirectoryViaPicker(): Promise<OpenedDirectoryResult | 'cancelled' | 'blocked'> {
  const win = window as WindowWithFsApi;
  if (!win.showDirectoryPicker) return 'blocked';

  try {
    const dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
    const result = await readFilesFromDirectory(dirHandle);
    return result;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    // In cross-origin iframes (like previews), SecurityError is expected -> fall back gracefully
    return 'blocked';
  }
}

export async function readFilesFromDirectory(dirHandle: FsDirectoryHandle): Promise<OpenedDirectoryResult> {
  const files: WorkspaceFile[] = [];
  const fileHandles = new Map<string, FsFileHandle>();

  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file' && isPlantUmlFilename(entry.name)) {
      const file = await entry.getFile();
      const content = await file.text();
      const id = `dir-${dirHandle.name}-${entry.name}`;
      files.push({
        id,
        name: entry.name,
        path: `${dirHandle.name}/${entry.name}`,
        content,
        savedContent: content,
        updatedAt: file.lastModified || Date.now(),
        source: 'local-folder',
      });
      fileHandles.set(id, entry);
    }
  }

  files.sort((a, b) => a.name.localeCompare(b.name));
  return {
    folderName: dirHandle.name,
    directoryHandle: dirHandle,
    files,
    fileHandles,
  };
}

export async function openLocalFilesViaPicker(): Promise<
  { files: WorkspaceFile[]; fileHandles: Map<string, FsFileHandle> } | 'cancelled' | 'blocked'
> {
  const win = window as WindowWithFsApi;
  if (!win.showOpenFilePicker) return 'blocked';

  try {
    const handles = await win.showOpenFilePicker({
      multiple: true,
      types: [
        {
          description: 'PlantUML Files',
          accept: { 'text/plain': ALLOWED_EXTENSIONS },
        },
      ],
    });
    const files: WorkspaceFile[] = [];
    const fileHandles = new Map<string, FsFileHandle>();
    for (const handle of handles) {
      const file = await handle.getFile();
      const content = await file.text();
      const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      files.push({
        id,
        name: file.name,
        path: file.name,
        content,
        savedContent: content,
        updatedAt: file.lastModified || Date.now(),
        source: 'local-file',
      });
      fileHandles.set(id, handle);
    }
    return { files, fileHandles };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    return 'blocked';
  }
}

export async function writeToFileHandle(handle: FsFileHandle, content: string): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function saveAsLocalFile(
  suggestedName: string,
  content: string
): Promise<{ saved: boolean; name: string; handle?: FsFileHandle; method: 'fs-api' | 'download' }> {
  const safeName = ensurePumlExtension(suggestedName);
  const win = window as WindowWithFsApi;

  if (win.showSaveFilePicker) {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: safeName,
        types: [
          {
            description: 'PlantUML Files',
            accept: { 'text/plain': ALLOWED_EXTENSIONS },
          },
        ],
      });
      await writeToFileHandle(handle, content);
      return { saved: true, name: handle.name, handle, method: 'fs-api' };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { saved: false, name: safeName, method: 'fs-api' };
      }
      // Fall back to standard download in restricted iframe
    }
  }

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, safeName);
  return { saved: true, name: safeName, method: 'download' };
}

export function downloadPumlFile(filename: string, content: string): string {
  const safeName = ensurePumlExtension(filename);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, safeName);
  return safeName;
}
