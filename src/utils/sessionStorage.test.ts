import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_STORAGE_KEY,
  clearAllSessionStorage,
  clearBackupStorage,
  DEFAULT_SESSION_PREFS,
  formatCacheTime,
  getDiagramTypeTag,
  loadSessionBackup,
  loadWorkspaceSession,
  saveSessionBackup,
  saveWorkspaceSession,
  SESSION_STORAGE_KEY,
  type StorageLike,
} from './sessionStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('session save and restore preserves collections, files, active file, viewMode, and prefs', () => {
  const store = createMemoryStorage();
  const savedAt = saveWorkspaceSession(
    {
      collections: [
        { id: 'c1', name: 'Core Flows', collapsed: true, source: 'workspace', createdAt: 100 },
      ],
      files: [
        {
          id: 'f1',
          name: 'login.puml',
          path: 'Core Flows/login.puml',
          content: '@startuml\nA -> B: hi\n@enduml',
          savedContent: '@startuml\n@enduml',
          updatedAt: 200,
          source: 'workspace',
          collectionId: 'c1',
        },
      ],
      activeFileId: 'f1',
      viewMode: 'editor',
      prefs: {
        ...DEFAULT_SESSION_PREFS,
        uiTheme: 'dark',
        diagramTheme: 'blueprint',
        pngScale: 3,
        sidebarOpen: false,
      },
    },
    store
  );

  assert.ok(typeof savedAt === 'number');
  const restored = loadWorkspaceSession(store);
  assert.ok(restored);
  assert.equal(restored.collections[0].name, 'Core Flows');
  assert.equal(restored.collections[0].collapsed, true);
  assert.equal(restored.files[0].content, '@startuml\nA -> B: hi\n@enduml');
  assert.equal(restored.activeFileId, 'f1');
  assert.equal(restored.viewMode, 'editor');
  assert.equal(restored.prefs.uiTheme, 'dark');
  assert.equal(restored.prefs.diagramTheme, 'blueprint');
  assert.equal(restored.prefs.pngScale, 3);
  assert.equal(restored.prefs.sidebarOpen, false);
});

test('loadWorkspaceSession gracefully handles corrupt JSON and migrates legacy keys', () => {
  const store = createMemoryStorage();
  store.setItem(SESSION_STORAGE_KEY, '{not-valid-json');
  assert.equal(loadWorkspaceSession(store), null);

  store.setItem(
    'puml-studio-collections-v2',
    JSON.stringify([{ id: 'col-1', name: 'Legacy', collapsed: false, source: 'workspace', createdAt: 1 }])
  );
  store.setItem(
    'puml-studio-files-v2',
    JSON.stringify([
      {
        id: 'file-1',
        name: 'old.puml',
        path: 'Legacy/old.puml',
        content: '@startuml\n@enduml',
        savedContent: '@startuml\n@enduml',
        updatedAt: 2,
        source: 'workspace',
        collectionId: 'col-1',
      },
    ])
  );
  store.setItem('puml-studio-active-v2', 'file-1');

  const migrated = loadWorkspaceSession(store);
  assert.ok(migrated);
  assert.equal(migrated.collections[0].name, 'Legacy');
  assert.equal(migrated.files[0].name, 'old.puml');
  assert.equal(migrated.activeFileId, 'file-1');
});

test('backup snapshot saves and restores independently from live session', () => {
  const store = createMemoryStorage();
  saveSessionBackup(
    {
      collections: [{ id: 'c1', name: 'Before Delete', collapsed: false, source: 'workspace', createdAt: 1 }],
      files: [
        {
          id: 'f1',
          name: 'keep.puml',
          path: 'Before Delete/keep.puml',
          content: '@startuml\n@enduml',
          savedContent: '@startuml\n@enduml',
          updatedAt: 2,
          source: 'workspace',
          collectionId: 'c1',
        },
      ],
      activeFileId: 'f1',
      viewMode: 'split',
      prefs: DEFAULT_SESSION_PREFS,
    },
    store
  );

  assert.ok(store.getItem(BACKUP_STORAGE_KEY));
  const backup = loadSessionBackup(store);
  assert.ok(backup);
  assert.equal(backup.collections[0].name, 'Before Delete');
  assert.equal(backup.files[0].name, 'keep.puml');
});

test('formatCacheTime pads hours and minutes cleanly', () => {
  const ts = new Date(2026, 11, 25, 9, 5, 0).getTime();
  assert.equal(formatCacheTime(ts), '09:05');
  assert.equal(formatCacheTime(null), '--:--');
});

test('getDiagramTypeTag classifies PlantUML diagram snippets accurately', () => {
  assert.equal(getDiagramTypeTag('@startmindmap\n* Root\n@endmindmap').label, 'MAP');
  assert.equal(getDiagramTypeTag('@startuml\nentity Users {\n* id : uuid\n}\n@enduml').label, 'ERD');
  assert.equal(getDiagramTypeTag('@startuml\nclass Order {\n+id: string\n}\n@enduml').label, 'CLS');
  assert.equal(getDiagramTypeTag('@startuml\nstart\n:Build;\nstop\n@enduml').label, 'ACT');
  assert.equal(getDiagramTypeTag('@startuml\n[*] --> Draft\n@enduml').label, 'STA');
  assert.equal(getDiagramTypeTag('@startuml\nactor User\nusecase "Login" as UC1\n@enduml').label, 'USE');
  assert.equal(getDiagramTypeTag('@startuml\npackage "Core" {\n[API]\n}\n@enduml').label, 'CMP');
  assert.equal(getDiagramTypeTag('@startuml\nactor User\nUser -> API: Login\n@enduml').label, 'SEQ');
});

test('normalizeSession clamps editor metrics and falls back on invalid theme or accent', () => {
  const store = createMemoryStorage();
  store.setItem(
    SESSION_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      savedAt: 1000,
      collections: [{ id: 'c1', name: 'Main', collapsed: false, source: 'workspace', createdAt: 1 }],
      files: [
        {
          id: 'f1',
          name: 'demo.puml',
          path: 'Main/demo.puml',
          content: '@startuml\n@enduml',
          savedContent: '@startuml\n@enduml',
          updatedAt: 1,
          source: 'workspace',
          collectionId: 'c1',
        },
      ],
      activeFileId: 'f1',
      viewMode: 'split',
      prefs: {
        uiTheme: 'dark',
        themePreset: 'unknown-preset',
        accentColor: 'neon-pink',
        editorFontSize: 99,
        editorLineHeight: 0.5,
        wordWrap: true,
        showLineNumbers: false,
        tabSize: 4,
      },
    })
  );

  const loaded = loadWorkspaceSession(store);
  assert.ok(loaded);
  assert.equal(loaded.prefs.themePreset, 'obsidian');
  assert.equal(loaded.prefs.accentColor, 'teal');
  assert.equal(loaded.prefs.editorFontSize, 20);
  assert.equal(loaded.prefs.editorLineHeight, 1.25);
  assert.equal(loaded.prefs.wordWrap, true);
  assert.equal(loaded.prefs.showLineNumbers, false);
  assert.equal(loaded.prefs.tabSize, 4);
});

test('clearBackupStorage removes only backup while clearAllSessionStorage wipes everything', () => {
  const store = createMemoryStorage();
  const payload = {
    collections: [{ id: 'c1', name: 'Core', collapsed: false, source: 'workspace' as const, createdAt: 1 }],
    files: [
      {
        id: 'f1',
        name: 'a.puml',
        path: 'Core/a.puml',
        content: '@startuml\n@enduml',
        savedContent: '@startuml\n@enduml',
        updatedAt: 1,
        source: 'workspace' as const,
        collectionId: 'c1',
      },
    ],
    activeFileId: 'f1',
    viewMode: 'split' as const,
    prefs: { ...DEFAULT_SESSION_PREFS, themePreset: 'midnight' as const, accentColor: 'indigo' as const },
  };
  saveWorkspaceSession(payload, store);
  saveSessionBackup(payload, store);
  store.setItem('puml-studio-prefs-v2', '{}');

  clearBackupStorage(store);
  assert.equal(store.getItem(BACKUP_STORAGE_KEY), null);
  assert.ok(store.getItem(SESSION_STORAGE_KEY));

  clearAllSessionStorage(store);
  assert.equal(store.getItem(SESSION_STORAGE_KEY), null);
  assert.equal(store.getItem(BACKUP_STORAGE_KEY), null);
  assert.equal(store.getItem('puml-studio-prefs-v2'), null);
});

test('empty v1 session still persists user theme and accent preferences', () => {
  const store = createMemoryStorage();
  saveWorkspaceSession(
    {
      collections: [],
      files: [],
      activeFileId: '',
      viewMode: 'split',
      prefs: { ...DEFAULT_SESSION_PREFS, uiTheme: 'dark', themePreset: 'forest', accentColor: 'emerald' },
    },
    store
  );

  const loaded = loadWorkspaceSession(store);
  assert.ok(loaded);
  assert.equal(loaded.collections.length, 0);
  assert.equal(loaded.files.length, 0);
  assert.equal(loaded.prefs.themePreset, 'forest');
  assert.equal(loaded.prefs.accentColor, 'emerald');
  assert.equal(loaded.prefs.splitOrientation, 'horizontal');
});

test('splitOrientation saves vertical and falls back to horizontal on invalid values', () => {
  const store = createMemoryStorage();
  saveWorkspaceSession(
    {
      collections: [],
      files: [],
      activeFileId: '',
      viewMode: 'split',
      prefs: { ...DEFAULT_SESSION_PREFS, splitOrientation: 'vertical' },
    },
    store
  );
  assert.equal(loadWorkspaceSession(store)?.prefs.splitOrientation, 'vertical');

  store.setItem(
    SESSION_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      savedAt: 1000,
      collections: [],
      files: [],
      activeFileId: '',
      viewMode: 'split',
      prefs: { splitOrientation: 'diagonal' },
    })
  );
  assert.equal(loadWorkspaceSession(store)?.prefs.splitOrientation, 'horizontal');
});
