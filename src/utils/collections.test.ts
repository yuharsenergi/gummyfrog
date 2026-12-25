import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllCollectionsBundle,
  buildSingleCollectionBundle,
  createCollection,
  moveFileToCollection,
  parseCollectionImport,
} from './collectionStorage';
import type { WorkspaceFile } from '../types/plantuml';

test('single collection export and import round-trip cleanly with fresh IDs', () => {
  const col = createCollection('API Staging');
  const files: WorkspaceFile[] = [
    {
      id: 'f-1',
      name: 'login.puml',
      path: 'API Staging/login.puml',
      content: '@startuml\nUser -> API: Login\n@enduml',
      savedContent: '@startuml\nUser -> API: Login\n@enduml',
      updatedAt: 1000,
      source: 'workspace',
      collectionId: col.id,
    },
    {
      id: 'f-2',
      name: 'other.puml',
      path: 'other.puml',
      content: '@startuml\nA -> B\n@enduml',
      savedContent: '@startuml\nA -> B\n@enduml',
      updatedAt: 2000,
      source: 'workspace',
      collectionId: 'other-col',
    },
  ];

  const bundle = buildSingleCollectionBundle(col, files);
  assert.equal(bundle.format, 'puml-studio-collection');
  assert.equal(bundle.collections.length, 1);
  assert.equal(bundle.collections[0].name, 'API Staging');
  assert.equal(bundle.collections[0].files.length, 1);

  const imported = parseCollectionImport(JSON.stringify(bundle));
  assert.equal(imported.collections.length, 1);
  assert.equal(imported.collections[0].name, 'API Staging');
  assert.notEqual(imported.collections[0].id, col.id);
  assert.equal(imported.files.length, 1);
  assert.equal(imported.files[0].collectionId, imported.collections[0].id);
  assert.equal(imported.files[0].name, 'login.puml');
  assert.equal(imported.files[0].content, files[0].content);
});

test('all collections export includes ungrouped files under Other', () => {
  const col = createCollection('Main');
  const files: WorkspaceFile[] = [
    {
      id: 'f-1',
      name: 'a.puml',
      path: 'Main/a.puml',
      content: '@startuml\nA -> B\n@enduml',
      savedContent: '@startuml\nA -> B\n@enduml',
      updatedAt: 100,
      source: 'workspace',
      collectionId: col.id,
    },
    {
      id: 'f-2',
      name: 'orphan.puml',
      path: 'orphan.puml',
      content: '@startuml\nC -> D\n@enduml',
      savedContent: '@startuml\nC -> D\n@enduml',
      updatedAt: 200,
      source: 'workspace',
      collectionId: null,
    },
  ];

  const bundle = buildAllCollectionsBundle([col], files);
  assert.equal(bundle.collections.length, 2);
  assert.equal(bundle.collections[0].name, 'Main');
  assert.equal(bundle.collections[1].name, 'Other');
  assert.equal(bundle.collections[1].files[0].name, 'orphan.puml');
});

test('parseCollectionImport rejects invalid JSON and missing structure', () => {
  assert.throws(() => parseCollectionImport('{not json'), /invalid/i);
  assert.throws(() => parseCollectionImport('{"hello":"world"}'), /collections/i);
  assert.throws(() => parseCollectionImport('{"collections":[]}'), /empty/i);
});

test('parseCollectionImport normalizes missing .puml extension and accepts standalone single object', () => {
  const single = JSON.stringify({
    name: 'Legacy Pack',
    files: [{ name: 'flow', content: '@startuml\nstart\nstop\n@enduml' }],
  });
  const res = parseCollectionImport(single);
  assert.equal(res.collections[0].name, 'Legacy Pack');
  assert.equal(res.files[0].name, 'flow.puml');
});

test('moveFileToCollection updates collectionId and path cleanly', () => {
  const c1 = createCollection('Satu');
  const c2 = createCollection('Dua');
  const files: WorkspaceFile[] = [
    {
      id: 'f-1',
      name: 'seq.puml',
      path: 'Satu/seq.puml',
      content: '',
      savedContent: '',
      updatedAt: 1,
      source: 'workspace',
      collectionId: c1.id,
    },
  ];

  const moved = moveFileToCollection(files, 'f-1', c2.id, [c1, c2]);
  assert.equal(moved[0].collectionId, c2.id);
  assert.equal(moved[0].path, 'Dua/seq.puml');
});
