import assert from 'node:assert/strict';
import { storeMedia, serializeMedia, resolveMedia } from '../src/lib/persistedMedia';
import { buildScenePartial, flushSceneResult, isSceneDirty } from '../src/lib/scenePersist';
import { captureProjectDocument, createProjectBundle, importProjectBundle } from '../src/lib/projectDocuments';
import { listRecovery, readRecovery, saveRecovery } from '../src/lib/projectRecovery';
import { useProjectConflict } from '../src/lib/projectConflict';
import { flushWorkspace, readWorkspace } from '../src/lib/workspacePersist';
import { useBoardStore } from '../src/store/useBoardStore';
import { uploadProjectMedia } from '../src/lib/uploadMedia';
import { buildThreeDPartial, flushThreeDResult } from '../src/lib/three3dPersist';
import { deleteProject, readProjectScene } from '../src/lib/projects';
import { useProjectStore } from '../src/store/useProjectStore';
import { useSceneStore } from '../src/store/useSceneStore';
import { use3DStore } from '../src/store/use3DStore';

const local = new Map<string, string>();
let failKey = '';
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (key: string) => local.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (failKey && key.startsWith(failKey)) throw new Error('Storage unavailable');
      local.set(key, value);
    },
    removeItem: (key: string) => local.delete(key),
  },
});

const blobs = new Map<string, Blob>();
let failDb = false;
Object.assign(globalThis, {
  indexedDB: {
    open: () => {
      const request: any = {};
      queueMicrotask(() => {
        if (failDb) { request.error = new Error('Storage unavailable'); request.onerror?.(); return; }
        request.result = {
          close() {},
          transaction() {
            const tx: any = {};
            const store = {
              put(value: Blob, key: string) { if (key) blobs.set(key, value); },
              delete(key: string) { blobs.delete(key); },
              get(key: string) {
                const req: any = {};
                queueMicrotask(() => { req.result = blobs.get(key); req.onsuccess?.(); });
                return req;
              },
            };
            tx.objectStore = () => store;
            setTimeout(() => tx.oncomplete?.(), 0);
            return tx;
          },
        };
        request.onsuccess?.();
      });
      return request;
    },
  },
});

async function run() {
  const url = await storeMedia(new Blob(['image'], { type: 'image/png' }));
  assert.ok(url);
  const saved = serializeMedia({ url });
  assert.match(saved.url, /^local-media:/);
  const restore = await resolveMedia(saved);
  const restored = restore(saved);
  assert.ok(restored.url.startsWith('blob:'));
  assert.deepEqual(serializeMedia(restored), saved);

  const projects = useProjectStore.getState();
  projects.bootstrap();
  const first = useProjectStore.getState().activeId!;
  useSceneStore.getState().setLogo({ url });
  assert.equal(buildScenePartial(useSceneStore.getState()).logo.url, saved.url);
  use3DStore.getState().setModelUrl(url, 'model.glb');
  const model = buildThreeDPartial(use3DStore.getState()).models[use3DStore.getState().effectId];
  assert.equal(model.url, saved.url);

  useProjectStore.getState().create('Second');
  const second = useProjectStore.getState().activeId!;
  assert.notEqual(first, second);
  use3DStore.getState().setSunIntensity(77);
  failKey = 'motion-3d-v1:';
  assert.equal(flushThreeDResult(), 'error');
  useProjectStore.getState().open(first);
  assert.equal(useProjectStore.getState().activeId, second);
  failKey = '';
  useProjectStore.getState().open(first);
  assert.equal(useProjectStore.getState().activeId, first);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(buildScenePartial(useSceneStore.getState()).logo.url, saved.url);
  assert.ok(useSceneStore.getState().logo.url?.startsWith('blob:'));
  assert.equal(buildThreeDPartial(use3DStore.getState()).models[use3DStore.getState().effectId].url, saved.url);
  assert.ok(readProjectScene(second));

  assert.equal(deleteProject(first), true);
  useProjectStore.getState().reconcileExternalDeletion();
  assert.equal(useProjectStore.getState().activeId, second);
  useSceneStore.getState().setLogo({ position: 'br' });
  useProjectStore.getState().open(second);

  await useSceneStore.getState().replaceAssetAt(0, {
    name: 'saved.png', url: URL.createObjectURL(new Blob(['saved'])), kind: 'image', blob: new Blob(['saved']),
  });
  const asset = useSceneStore.getState().assets[0];
  assert.ok(asset.blobId && blobs.has(asset.blobId));
  const savedAsset = buildScenePartial(useSceneStore.getState()).assets[0];
  useSceneStore.getState().hydrate({ ...buildScenePartial(useSceneStore.getState()), assets: [savedAsset] });
  await useSceneStore.getState().rehydrateUploads();
  assert.ok(useSceneStore.getState().assets[0].url.startsWith('blob:'));

  const active = useProjectStore.getState().activeId!;
  useBoardStore.getState().setCount(7);
  assert.equal(flushWorkspace(), 'saved');
  assert.equal(readWorkspace(active)?.board.count, 7);
  const document = captureProjectDocument('Portable test');
  const bundle = await createProjectBundle(document);
  assert.ok(Object.keys(bundle.media).length > 0);
  const imported = await importProjectBundle(JSON.stringify(bundle));
  assert.notEqual(imported.scene.assets[0].blobId, document.scene.assets[0].blobId);
  assert.equal(imported.workspace?.board.count, 7);
  await saveRecovery(active, document);
  const entries = listRecovery(active);
  assert.equal(entries.length, 1);
  assert.deepEqual(await readRecovery(entries[0]), JSON.parse(JSON.stringify(document)));
  // Failed scene writes retain the pending edit and can be retried.
  useSceneStore.getState().setLogo({ position: 'tr' });
  failKey = `motion-project-${active}`;
  assert.equal(flushSceneResult(), 'error');
  assert.equal(isSceneDirty(), true);
  failKey = '';
  assert.equal(flushSceneResult(), 'saved');
  assert.equal(isSceneDirty(), false);

  // Recovery metadata failure must remove the newly written blob.
  const blobCount = blobs.size;
  failKey = 'motion-recovery-v1:';
  await assert.rejects(saveRecovery(active, document));
  assert.equal(blobs.size, blobCount);
  assert.equal(listRecovery(active).length, 1);
  failKey = '';
  for (let i = 0; i < 6; i++) await saveRecovery(active, document);
  assert.equal(listRecovery(active).length, 5);
  assert.equal(blobs.size, blobCount + 4);
  await assert.rejects(readRecovery({ id: 'missing', createdAt: 0 }));
  useSceneStore.getState().setLogo({ position: 'tl' });
  useProjectConflict.getState().setConflict(active);
  assert.equal(flushSceneResult(), 'error');
  useProjectConflict.getState().setConflict(null);
  const applied: string[] = [];
  await Promise.all([
    uploadProjectMedia(new Blob(['first']), () => applied.push('first'), 'test-slot'),
    uploadProjectMedia(new Blob(['second']), () => applied.push('second'), 'test-slot'),
  ]);
  assert.deepEqual(applied, ['second']);
  assert.ok(useProjectStore.getState().importDocument(imported));
  assert.equal(useBoardStore.getState().count, 7);

  failDb = true;
  await assert.rejects(saveRecovery(active, document));
  assert.equal(listRecovery(active).length, 5);
  const before = useSceneStore.getState().assets;
  await useSceneStore.getState().replaceAssetAt(0, {
    name: 'failed.png', url: URL.createObjectURL(new Blob(['x'])), kind: 'image', blob: new Blob(['x']),
  });
  assert.equal(useSceneStore.getState().assets, before);
  assert.equal(await storeMedia(new Blob(['x'])), null);
  URL.revokeObjectURL(restored.url);
  console.log('Persistence regression checks passed.');
}

void run().catch((error) => { console.error(error); process.exitCode = 1; });
