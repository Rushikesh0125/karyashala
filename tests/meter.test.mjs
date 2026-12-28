import test from 'node:test';
import assert from 'node:assert/strict';
import { Meter } from '../api/meter.js';
import { handle } from '../api/handler.js';
import { toWav } from '../web/wav.js';

const limits = { day: 100, visitor: 60, shares: 2, bytes: 50 };
const noon = Date.UTC(2026, 11, 28, 6, 30), DAY = 86_400_000;

test('one visitor, and then everyone, is stopped at the limit until midnight in India', () => {
  const m = new Meter({}, limits);
  assert.equal(m.spend('a', 60, noon), null);
  assert.match(m.spend('a', 1, noon), /You have reached/);
  assert.equal(m.spend('b', 40, noon), null);
  assert.match(m.spend('c', 1, noon), /Today's free use/);
  assert.ok(m.spend('c', 1, Date.UTC(2026, 11, 28, 18, 29)));
  assert.equal(m.spend('c', 1, Date.UTC(2026, 11, 28, 18, 31)), null);
  assert.deepEqual(Object.keys(m.s.who), ['c']);
});
test('a refused request costs nothing, and unused money goes back once', () => {
  const m = new Meter({}, limits);
  m.spend('a', 50, noon);
  m.hold('a', 'job', 50);
  m.spend('a', 50, noon);
  assert.equal(m.s.total, 50);
  m.settle('job', 10);
  m.settle('job', 10);
  m.settle('unknown', 0);
  assert.equal(m.s.total, 10);
  assert.equal(m.s.who.a.spent, 10);
});
test('storage is limited, and comes back when takes are deleted or expire', () => {
  const m = new Meter({}, limits);
  assert.equal(m.room('a', 't1', 30, noon + DAY, noon), null);
  assert.match(m.room('b', 't2', 30, noon + DAY, noon), /no space/);
  m.free('t1');
  assert.equal(m.room('b', 't2', 30, noon + DAY, noon), null);
  assert.equal(m.room('b', 't3', 30, noon + 3 * DAY, noon + DAY + 1), null);
  assert.equal(m.room('a', 't4', 1, noon + 3 * DAY, noon + DAY + 1), null);
  assert.equal(m.room('a', 't4', 1, noon + 3 * DAY, noon + DAY + 1), null);
  assert.match(m.room('a', 't5', 1, noon + 3 * DAY, noon + DAY + 1), /as many/);
});
test('it survives being saved and loaded', () => {
  const m = new Meter({}, limits);
  m.spend('a', 60, noon);
  assert.ok(new Meter(structuredClone(m.s), limits).spend('a', 1, noon));
});
test('nothing is sent to Sarvam once the limit is reached', async (t) => {
  const sent = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const env = { SARVAM_API_KEY: 'test', spend: async (paise) => { assert.ok(paise > 0); return 'Enough for today'; } };
  const go = async (path, body) => {
    const made = new Response(body), bytes = await made.arrayBuffer();
    return handle(new Request(`http://localhost${path}`, { method: 'POST', body: bytes, headers: { 'content-length': String(bytes.byteLength), 'content-type': made.headers.get('content-type') ?? 'application/json' } }), env);
  };
  const file = (name, data = 'x', more = {}) => { const f = new FormData(); f.set('file', new File([data], name)); for (const k in more) f.set(k, more[k]); return f; };
  const wav = toWav([new Float32Array(16000)], 16000);
  for (const [path, body] of [
    ['/api/hear?lang=hi-IN', wav], ['/api/read', file('a.pdf')], ['/api/read', file('a.jpg')], ['/api/read', file('a.wav', wav)],
    ['/api/outline', '{"text":"hi"}'], ['/api/understand', '{"text":"hi"}'], ['/api/say', '{"lang":"hi-IN","lines":["hi"]}'],
    ['/api/voice', '{"text":"hi","lang":"hi-IN","speaker":"kabir_hi_conversational"}'],
  ]) {
    const res = await go(path, body);
    assert.equal(res.status, 403, path);
    assert.equal((await res.json()).error, 'Enough for today');
  }
  assert.equal(sent.mock.callCount(), 0);
});
test('sound in another format is refused, because its price could not be known', async () => {
  const bytes = await toWav([new Float32Array(16000)], 16000).arrayBuffer();
  new DataView(bytes).setUint32(28, 8000, true);
  const res = await handle(new Request('http://localhost/api/hear?lang=hi-IN', { method: 'POST', body: bytes }), { SARVAM_API_KEY: 'test' });
  assert.equal(res.status, 415);
});
