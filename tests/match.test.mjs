import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { match, words } from '../web/match.js';

const scene = JSON.parse(fs.readFileSync(new URL('../web/scene.json', import.meta.url)));
const L = scene.lines.map((l) => l.text);

test('every line matches itself and spelling variants', () => {
  for (const t of L) {
    assert.ok(match(t, t).done, t);
    assert.ok(match(t, t.replace(/़/g, '').replace(/ँ/g, 'ं').replace(/[।,?!]/g, '')).done, t);
  }
});
test('numbers written as digits still match', () => {
  assert.deepEqual(words('2 कप'), words('दो कप'));
  assert.ok(match(L[2], 'मीरा 3 साल बाद घर का रास्ता याद आया').done);
});
test('silence and unrelated speech never finish a line', () => {
  for (const t of L) {
    assert.ok(!match(t, '').done, t);
    assert.ok(!match(t, 'आज मौसम बहुत अच्छा रहेगा').done, t);
  }
});
test('one line is never mistaken for another', () => {
  for (const a of L) for (const b of L) if (a !== b) assert.ok(!match(a, b).done, `${b} -> ${a}`);
});
test('the first two words are not enough to end a longer line', () => {
  for (const t of L) if (words(t).length > 4) assert.ok(!match(t, t.split(' ').slice(0, 2).join(' ')).done, t);
});
test('a pause in the middle of a two-part line keeps the turn', () => {
  assert.ok(!match(L[3], 'रास्ता कभी भूली नहीं थी').done);
  assert.ok(!match(L[5], 'मैं चाय पीने नहीं आई').done);
});
test('a small paraphrase is accepted', () => {
  assert.ok(match(L[9], 'तो आपने एक बार फ़ोन क्यों नहीं किया').done);
  assert.ok(match(L[7], 'आपने ही तो कहा था कि ये घर मेरा नहीं है').done);
});
