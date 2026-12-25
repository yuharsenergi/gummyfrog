import type {
  CollectionExportBundle,
  DiagramCollection,
  ExportedCollectionItem,
  WorkspaceFile,
} from '../types/plantuml';
import { sanitizeFilename, triggerBlobDownload } from './exportDiagram';
import { ensurePumlExtension } from './localFiles';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createCollection(
  name: string,
  source: DiagramCollection['source'] = 'workspace'
): DiagramCollection {
  return {
    id: makeId('col'),
    name: name.trim() || 'New Collection',
    collapsed: false,
    createdAt: Date.now(),
    source,
  };
}

export function buildSingleCollectionBundle(
  collection: DiagramCollection,
  files: WorkspaceFile[]
): CollectionExportBundle {
  const colFiles = files.filter((f) => f.collectionId === collection.id);
  return {
    format: 'puml-studio-collection',
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: [
      {
        name: collection.name,
        files: colFiles.map((f) => ({
          name: f.name,
          content: f.content,
          updatedAt: f.updatedAt,
        })),
      },
    ],
  };
}

export function buildAllCollectionsBundle(
  collections: DiagramCollection[],
  files: WorkspaceFile[]
): CollectionExportBundle {
  const exported: ExportedCollectionItem[] = collections.map((col) => ({
    name: col.name,
    files: files
      .filter((f) => f.collectionId === col.id)
      .map((f) => ({
        name: f.name,
        content: f.content,
        updatedAt: f.updatedAt,
      })),
  }));

  const ungrouped = files.filter(
    (f) => !f.collectionId || !collections.some((c) => c.id === f.collectionId)
  );
  if (ungrouped.length > 0) {
    exported.push({
      name: 'Other',
      files: ungrouped.map((f) => ({
        name: f.name,
        content: f.content,
        updatedAt: f.updatedAt,
      })),
    });
  }

  return {
    format: 'puml-studio-collection',
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: exported,
  };
}

export function downloadCollectionJson(bundle: CollectionExportBundle, baseName: string): string {
  const filename = sanitizeFilename(baseName, 'puml-collection.json');
  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

export interface ParsedImportResult {
  collections: DiagramCollection[];
  files: WorkspaceFile[];
}

export function parseCollectionImport(rawJson: string): ParsedImportResult {
  let data: unknown;
  try {
    data = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid or corrupted JSON file.');
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Unrecognized collection file format.');
  }

  const record = data as Record<string, unknown>;
  let rawCollections: unknown[] = [];

  if (Array.isArray(record.collections)) {
    rawCollections = record.collections;
  } else if (typeof record.name === 'string' && Array.isArray(record.files)) {
    // Allow importing a standalone single-collection object too
    rawCollections = [record];
  } else {
    throw new Error('Invalid collection JSON structure (missing "collections" field).');
  }

  if (rawCollections.length === 0) {
    throw new Error('Collection file is empty.');
  }

  const collections: DiagramCollection[] = [];
  const files: WorkspaceFile[] = [];
  const now = Date.now();

  for (let ci = 0; ci < rawCollections.length; ci++) {
    const item = rawCollections[ci];
    if (!item || typeof item !== 'object') continue;
    const colObj = item as Record<string, unknown>;
    const colName =
      typeof colObj.name === 'string' && colObj.name.trim()
        ? colObj.name.trim()
        : `Imported Collection ${ci + 1}`;
    const colId = makeId('col');

    collections.push({
      id: colId,
      name: colName,
      collapsed: false,
      createdAt: now + ci,
      source: 'imported',
    });

    const rawFiles = Array.isArray(colObj.files) ? colObj.files : [];
    for (let fi = 0; fi < rawFiles.length; fi++) {
      const f = rawFiles[fi];
      if (!f || typeof f !== 'object') continue;
      const fObj = f as Record<string, unknown>;
      const rawName =
        typeof fObj.name === 'string' && fObj.name.trim()
          ? fObj.name.trim()
          : `diagram-${fi + 1}.puml`;
      const name = ensurePumlExtension(rawName);
      const content = typeof fObj.content === 'string' ? fObj.content : '';
      const updatedAt = typeof fObj.updatedAt === 'number' ? fObj.updatedAt : now;

      files.push({
        id: makeId('imp'),
        name,
        path: `${colName}/${name}`,
        content,
        savedContent: content,
        updatedAt,
        source: 'workspace',
        collectionId: colId,
      });
    }
  }

  if (collections.length === 0) {
    throw new Error('No valid collections found to import.');
  }

  return { collections, files };
}

export function moveFileToCollection(
  files: WorkspaceFile[],
  fileId: string,
  targetCollectionId: string | null,
  collections: DiagramCollection[]
): WorkspaceFile[] {
  const targetCol = targetCollectionId
    ? collections.find((c) => c.id === targetCollectionId)
    : undefined;
  return files.map((f) => {
    if (f.id !== fileId) return f;
    return {
      ...f,
      collectionId: targetCollectionId,
      path: targetCol ? `${targetCol.name}/${f.name}` : f.name,
      updatedAt: Date.now(),
    };
  });
}
