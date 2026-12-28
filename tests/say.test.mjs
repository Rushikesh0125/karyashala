import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spell, fits, settle, sounds, split } from '../web/say.js';

const scenes = JSON.parse(fs.readFileSync('web/scenes/index.json')).map((s) => JSON.parse(fs.readFileSync(`web/scenes/${s}.json`)));
test('every word of the sample scenes has one believable sound', () => {
  for (const s of scenes.filter((x) => x.lang !== 'en-IN')) for (const l of s.lines) for (const [text, roman] of [[l.text, l.roman], [l.cover, l.coverRoman]]) {
    assert.equal(split(roman).length, split(text).length, text);
    split(text).forEach((w, i) => assert.ok(fits(w, split(roman)[i], s.lang), `${w} ${split(roman)[i]}`));
  }
});
test('every script can be spelled without the AI', () => {
  const cases = { 'hi-IN': ['ज़रूर', 'zaroor'], 'ta-IN': ['என்னோடது', 'ennodadhu'], 'te-IN': ['బయట', 'bayata'], 'bn-IN': ['জন্য', 'jonno'], 'mr-IN': ['पटकन', 'patkan'], 'kn-IN': ['ಮನೆ', 'mane'], 'ml-IN': ['കള്ളം', 'kallam'], 'gu-IN': ['વરસાદ', 'varsaad'], 'pa-IN': ['ਬੱਸ', 'bass'], 'od-IN': ['ବହୁତ', 'bahuta'] };
  for (const [lang, [word, sound]] of Object.entries(cases)) assert.equal(spell(word, lang), sound, lang);
});
test('a wrong, missing or split-up answer from the AI is replaced', () => {
  assert.equal(settle('அந்த வடை', ['andha', 'dugunda'], 'ta-IN'), 'andha vadai');
  assert.equal(settle('ಹೆದರಬೇಡಿ.', ['hedarabeli'], 'kn-IN'), 'hedarabedi');
  assert.equal(settle('तीन साल', undefined, 'hi-IN'), 'teen saal');
  assert.equal(split(settle('एक दो', ['e k', '<b>do</b>'], 'hi-IN')).length, 2);
});
test('words already in English letters are not repeated', () => {
  assert.deepEqual(sounds('Bas ek chai.', undefined, 'hi-IN').map((x) => x[1]), ['', '', '']);
  assert.deepEqual(sounds('ठीक है OK', undefined, 'hi-IN').map((x) => x[1]), ['theek', 'hai', '']);
});
test('only the word itself is sent to be spoken, with its vowel signs intact', async () => {
  globalThis.Audio ??= class {}; globalThis.indexedDB ??= { open: () => ({}) };
  const { bare } = await import('../web/hear.js');
  assert.deepEqual(['குடுங்க.', '"Fine,', "can't", 'है।', '—', 'चाबी...'].map(bare), ['குடுங்க', 'Fine', "can't", 'है', '', 'चाबी']);
});
