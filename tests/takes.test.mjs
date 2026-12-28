import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { handle } from '../api/handler.js';
import { takes, sweep, KEEP } from '../api/takes.js';
import { diskStore } from '../api/disk-store.js';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'karyashala-'));
const STORE = diskStore(dir);
test.after(() => fs.rm(dir, { recursive: true, force: true }));

const info = { scene: 'chaabi', role: 'meera', name: 'Asha', marks: [{ i: 1, start: 3, end: 5 }, { i: 3, start: 9, end: 14 }], aims: { 3: 'hurt' } };
const rec = (type = 'video/webm;codecs=vp9', data = '0123456789') => new Blob([data], { type });
const call = async (method, url, { data, media, headers = {} } = {}, env = { STORE }) => {
  const body = data ? JSON.stringify(data) : media && await media.arrayBuffer();
  if (body) headers = { 'content-type': media?.type ?? 'application/json', 'content-length': String(new Blob([body]).size), ...headers };
  return handle(new Request(`http://localhost${url}`, { method, headers, body }), env);
};
const share = async (over = {}, env) => {
  const made = await (await call('POST', '/api/takes', { data: { ...info, type: rec().type, ...over } }, env)).json();
  if (made.id) await call('PUT', `/api/takes/${made.id}/video`, { media: rec(), headers: { 'x-owner-key': made.key } }, env);
  return made;
};
const demoFor = async (id, media) => (await (await call('POST', `/api/takes/${id}/demos`, { media })).json()).demo;

test('a friend can watch but is not told the intended feeling until they reply', async () => {
  const { id } = await share();
  const seen = await (await call('GET', `/api/takes/${id}`)).json();
  assert.deepEqual(seen.ask, [3]);
  assert.ok(!JSON.stringify(seen).includes('hurt') && !('owner' in seen));
  const sent = await call('POST', `/api/takes/${id}/replies`, { data: { name: 'Ravi', guesses: { 3: 'angry', 1: 'cold' } } });
  assert.deepEqual((await sent.json()).aims, { 3: 'hurt' });
});
test('only the actor can read replies, see demos or delete', async () => {
  const { id, key } = await share();
  const demo = await demoFor(id, rec('video/mp4', 'demo'));
  await call('POST', `/api/takes/${id}/replies`, { data: { name: 'Coach', coach: true, demoLine: 3, note: 'Softer', demo, demoType: 'video/mp4' } });
  assert.equal((await call('PUT', `/api/takes/${id}/video`, { media: rec() })).status, 403);
  const mine = { headers: { 'x-owner-key': key } }, wrong = { headers: { 'x-owner-key': 'x' } };
  assert.equal((await call('GET', `/api/takes/${id}/replies`)).status, 403);
  assert.equal((await call('GET', `/api/takes/${id}/replies`, wrong)).status, 403);
  const [r] = await (await call('GET', `/api/takes/${id}/replies`, mine)).json();
  assert.ok(r.coach && r.demo.line === 3);
  assert.equal((await call('GET', `/api/takes/${id}/replies/${r.id}`)).status, 403);
  assert.equal(await (await call('GET', `/api/takes/${id}/replies/${r.id}`, mine)).text(), 'demo');
  assert.equal((await call('DELETE', `/api/takes/${id}`, wrong)).status, 403);
  assert.equal((await call('DELETE', `/api/takes/${id}`, mine)).status, 200);
  assert.equal((await call('GET', `/api/takes/${id}/video`)).status, 404);
  assert.deepEqual(await STORE.list(`${id}/`), []);
});
test('video supports jumping around', async () => {
  const { id } = await share();
  const part = await call('GET', `/api/takes/${id}/video`, { headers: { range: 'bytes=2-4' } });
  assert.equal(part.status, 206);
  assert.equal(await part.text(), '234');
  assert.equal(await (await call('GET', `/api/takes/${id}/video`, { headers: { range: 'bytes=-3' } })).text(), '789');
  assert.equal((await call('GET', `/api/takes/${id}/video`, { headers: { range: 'bytes=99-' } })).status, 416);
});
test('takes disappear after 7 days', async () => {
  const { id } = await share(), later = Date.now() + KEEP + 1000;
  const old = await share();
  assert.equal((await takes(new Request('http://localhost/'), { STORE }, `/${id}`, later)).status, 404);
  await sweep(STORE, later);
  assert.deepEqual(await STORE.list(`${old.id}/`), []);
});
test('bad uploads are refused', async () => {
  const post = (data, headers) => call('POST', '/api/takes', { data, headers });
  const good = { ...info, type: 'video/webm' };
  assert.equal((await post({ ...info, type: 'text/html' })).status, 415);
  assert.equal((await post({ type: 'video/webm' })).status, 400);
  assert.equal((await post(good, { 'content-length': '999999999' })).status, 413);
  assert.equal((await post(good, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(good, { origin: 'null' })).status, 403);
  const mine = await share(), put = (media, headers) => call('PUT', `/api/takes/${mine.id}/video`, { media, headers: { 'x-owner-key': mine.key, ...headers } });
  assert.equal((await put(rec('text/html'))).status, 415);
  assert.equal((await put(rec(), { 'content-length': '24000001' })).status, 413);
  const { id } = await share();
  assert.equal((await call('POST', `/api/takes/${id}/replies`, { data: { name: 'Empty' } })).status, 400);
  assert.equal((await call('GET', '/api/takes/..%2f..%2f.env')).status, 404);
});
test('one take stops at 30 replies', async () => {
  const { id } = await share();
  const send = () => call('POST', `/api/takes/${id}/replies`, { data: { note: 'hi' } });
  for (let n = 0; n < 30; n++) assert.equal((await send()).status, 201);
  assert.equal((await send()).status, 429);
});
test("the actor's own script travels with the take, and a broken one is refused", async () => {
  const script = { id: 'myscene', lang: 'hi-IN', title: 'T', titleEn: 'T', roles: { ra: { name: 'A', nameEn: 'A' }, rb: { name: 'B', nameEn: 'B' } }, cast: { ra: { speaker: 'made_up', pace: 1 } }, media: 'x',
    lines: [{ who: 'ra', text: 'One', feel: 'calm' }, { who: 'rb', text: 'Two', feel: 'hurt' }] };
  const own = { scene: 'myscene', role: 'rb', marks: [{ i: 1, start: 1, end: 2 }], aims: { 1: 'hurt' }, script };
  const seen = await (await call('GET', `/api/takes/${(await share(own)).id}`)).json();
  assert.equal(seen.script.lines[1].text, 'Two');
  assert.ok(!('media' in seen.script) && seen.script.cast.ra.speaker !== 'made_up');
  for (const bad of [{ lines: [] }, { lang: 'xx' }, { id: 'other' }, { lines: [{ who: 'zz', text: 'x' }] }]) assert.ok((await share({ ...own, script: { ...script, ...bad } })).error);
});
test('a hosted copy can refuse a recording when it is full, and keeps nothing', async () => {
  const asked = [], env = { STORE, room: async (id, bytes, until) => { asked.push([id, bytes, until > Date.now()]); return 'Full'; } };
  const { id, key } = await share({}, env);
  assert.deepEqual(asked, [[id, 10, true]]);
  assert.equal((await call('PUT', `/api/takes/${id}/video`, { media: rec(), headers: { 'x-owner-key': key } }, env)).status, 403);
  assert.equal((await call('GET', `/api/takes/${id}/video`)).status, 404);
});
