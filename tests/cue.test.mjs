import test from 'node:test';
import assert from 'node:assert/strict';
import { createCue, AFTER_HINT, AFTER_FULL } from '../web/cue.js';

const run = (cue, from, to, state) => {
  const out = [];
  for (let t = from; t <= to; t = +(t + 0.1).toFixed(1)) {
    const a = cue.tick(t, state(t));
    if (a) out.push([a, t]);
  }
  return out;
};
const quiet = () => ({ speaking: false, busy: false });

test('a frozen actor gets a hint, then the line, then a cover', () => {
  const got = run(createCue({ wait: 3, now: 0 }), 0, 3 + AFTER_HINT + AFTER_FULL + 1, quiet);
  assert.deepEqual(got.slice(0, 3).map((x) => x[0]), ['hint', 'full', 'cover']);
  assert.ok(Math.abs(got[0][1] - 3) < 0.2);
});
test('a dramatic pause inside the allowance is left alone', () => {
  assert.deepEqual(run(createCue({ wait: 4, now: 0 }), 0, 3.8, quiet), []);
});
test('speaking resets the clock', () => {
  assert.deepEqual(run(createCue({ wait: 3, now: 0 }), 0, 5, (t) => ({ speaking: t > 2 && t < 2.5, busy: false })), []);
});
test('someone stuck halfway gets the whole line straight away', () => {
  const got = run(createCue({ wait: 3, now: 0 }), 0, 6, (t) => ({ speaking: t < 1, busy: false }));
  assert.equal(got[0][0], 'full');
});
test('nothing is whispered while words are being checked', () => {
  assert.deepEqual(run(createCue({ wait: 2, now: 0 }), 0, 10, () => ({ speaking: false, busy: true })), []);
});
test('asking for the line gives its opening, then all of it, and never a cover', () => {
  const cue = createCue({ wait: 3, now: 0 });
  assert.deepEqual([cue.ask(0.5), cue.ask(1), cue.ask(1.5)], ['hint', 'full', 'full']);
  assert.equal(cue.helped, 2);
  assert.equal(cue.tick(1.5 + AFTER_FULL - 0.1, quiet()), null);
});
