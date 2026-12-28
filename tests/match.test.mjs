import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { match, words, hintOf } from '../web/match.js';
import { FEELINGS } from '../web/ui.js';

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../web/scenes/${n}.json`, import.meta.url)));
const scenes = read('index').map(read);
const L = scenes[0].lines.map((l) => l.text);
const ALL = scenes.flatMap((s) => s.lines.map((l) => l.text));

test('every line matches itself and spelling variants', () => {
  for (const t of ALL) {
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
  for (const s of scenes) for (const a of s.lines) for (const b of s.lines) if (a !== b) assert.ok(!match(a.text, b.text).done, `${b.text} -> ${a.text}`);
});
test('the first two words are not enough to end a longer line', () => {
  for (const t of ALL) if (words(t).length > 4) assert.ok(!match(t, t.split(' ').slice(0, 2).join(' ')).done, t);
});
test('a pause in the middle of a two-part line keeps the turn', () => {
  assert.ok(!match(L[3], 'रास्ता कभी भूली नहीं थी').done);
  assert.ok(!match(L[5], 'मैं चाय पीने नहीं आई').done);
});
test('a small paraphrase is accepted', () => {
  assert.ok(match(L[9], 'तो आपने एक बार फ़ोन क्यों नहीं किया').done);
  assert.ok(match(L[7], 'आपने ही तो कहा था कि ये घर मेरा नहीं है').done);
});
test('the other actor covering is never mistaken for the line itself', () => {
  for (const s of scenes) for (const l of s.lines) assert.notEqual(l.cover, l.text);
});
test('a hint never gives away the whole line', () => {
  for (const t of ALL) assert.ok(words(hintOf(t)).length < words(t).length, t);
});
test('every scene is complete and every clip is recorded', () => {
  for (const s of scenes) {
    const roles = Object.keys(s.roles);
    assert.equal(roles.length, 2);
    const clips = JSON.parse(fs.readFileSync(new URL(`../web/audio/${s.id}/manifest.json`, import.meta.url)));
    s.lines.forEach((l, i) => {
      assert.ok(roles.includes(l.who) && l.cover && l.wait > 0 && FEELINGS[l.feel], `${s.id} ${i}`);
      for (const k of ['line', 'cover', 'hint', 'full']) {
        assert.ok(clips[`${k}_${i}`]?.dur > 0.2 && fs.existsSync(new URL(`../web/audio/${s.id}/${k}_${i}.mp3`, import.meta.url)), `${s.id} ${k}_${i}`);
      }
    });
  }
});

test('words the recogniser joined or split still count', () => {
  assert.ok(match('बसा बाई. तिकीट माझ्याकडून.', 'बसाबाई, तिकीट माझ्याकडून.').done);
  assert.deepEqual(match('बसा बाई. तिकीट माझ्याकडून.', 'बसाबाई, तिकीट माझ्याकडून.').hit, [true, true, true, true]);
  assert.ok(match('Notice period', 'not ice period').done);
  // A word that was never said is not forgiven because its neighbour was.
  assert.deepEqual(match('a longword', 'longword').hit, [false, true]);
});
