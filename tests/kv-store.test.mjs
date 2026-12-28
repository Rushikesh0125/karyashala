import test from 'node:test';
import assert from 'node:assert/strict';
import { kvStore } from '../api/kv-store.js';

test('recordings go to KV, everything else to the index, and deleting a take clears both', async () => {
  const kv = new Map(), index = new Map(), id = 'a'.repeat(22), other = 'b'.repeat(22), until = Date.now() + 1000;
  const store = kvStore(
    { put: async (k, b, o) => { assert.ok(o.expiration * 1000 >= Date.now() + 60_000); kv.set(k, b); }, get: async (k) => kv.get(k) ?? null, delete: async (k) => kv.delete(k) },
    { put: async (k, b) => index.set(k, b), get: async (k) => index.get(k) ?? null, list: async (p) => [...index.keys()].filter((k) => k.startsWith(p)),
      remove: async (p) => [...index.keys()].filter((k) => k.startsWith(p) && index.delete(k)) });
  for (const take of [id, other]) for (const part of ['meta', 'take', 'reply-x', 'demo-y']) await store.put(`${take}/${part}`, new Uint8Array([1]), until);
  assert.deepEqual([...kv.keys()].filter((k) => k.startsWith(id)), [`${id}/take`, `${id}/demo-y`]);
  assert.equal(index.get(`${id}/take`), null);
  assert.deepEqual(await store.list(`${id}/reply-`), [`${id}/reply-x`]);
  await store.remove(`${id}/`);
  assert.equal(await store.get(`${id}/meta`), null);
  assert.equal(await store.get(`${id}/take`), null);
  assert.equal(kv.size, 2);
  await assert.rejects(store.remove(''));
});
