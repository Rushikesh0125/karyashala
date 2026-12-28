import test from 'node:test';
import assert from 'node:assert/strict';
import { build, check, cut, hasScenes, parts, castFor } from '../web/build.js';
import { pagesToText, soundToText } from '../api/scripts.js';
import { handle } from '../api/handler.js';
import { VOICES, LANGS } from '../web/voices.js';
import { whisper, request } from '../web/clips.js';

const SCRIPT = `INT. CANTEEN - NIGHT

RAGHU wipes the counter.

IMRAN
Bhaiya, do chai. Ek mein cheeni kam.

RAGHU
(without looking)
Band ho gaya. Ghadi dekhi hai?

SANA (V.O.)
Bas ek chai.`;
const person = (name, voice = 'man') => ({ name, name_english: name, voice, age: 'adult', about: '', wants: '' });
const line = (p, text, native = text) => ({ person: p, text, native, english: 'x', direction: '', feeling: 'calm', pause_before: false });
const ai = (lines) => ({ title: 'T', title_english: 'T', language: 'hi-IN', kind: 'Drama', setup: '', people: [person('IMRAN'), person('RAGHU'), person('SANA', 'woman'), person('MEENA', 'woman')], lines });
const ALL = [line('IMRAN', 'Bhaiya, do chai. Ek mein cheeni kam.', 'भैया, दो चाय। एक में चीनी कम।'), line('RAGHU', 'Band ho gaya. Ghadi dekhi hai?', 'बंद हो गया। घड़ी देखी है?'), line('SANA (V.O.)', 'Bas ek chai.', 'बस एक चाय।')];

test('a faithful reading has no doubts, and only people who speak get a part', () => {
  const { scene, missing } = build(ai(ALL), SCRIPT);
  assert.deepEqual(missing, []);
  assert.ok(scene.lines.every((l) => !l.changed && l.spoken));
  assert.deepEqual(Object.values(scene.roles).map((r) => r.name), ['Imran', 'Raghu', 'Sana']);
  assert.match(scene.id, /^[a-z]{1,20}$/);
});
test('a line the AI dropped is reported', () => {
  const { missing, scene } = build(ai([ALL[0], ALL[2]]), SCRIPT);
  assert.equal(missing.length, 1);
  assert.match(missing[0].text, /Band ho gaya/);
  assert.ok(scene.lines.length === 2 && missing[0].who in scene.roles);
});
test('a line the AI reworded is marked', () => {
  const { scene } = build(ai([ALL[0], line('RAGHU', 'Canteen band ho chuka hai.'), ALL[2]]), SCRIPT);
  assert.deepEqual(scene.lines.map((l) => !!l.changed), [false, true, false]);
});
test('"Name: words" scripts are checked too, in any alphabet', () => {
  const src = 'மீரா: நீ ஏன் சொல்லவே இல்ல?\nகார்த்திக்: பயந்துட்டேன்.\nமீரா: இப்போ இழக்கப் போற.';
  const got = [{ text: 'நீ ஏன் சொல்லவே இல்ல?' }, { text: 'இப்போ இழக்கப் போற.' }];
  assert.deepEqual(check(got, src, ['மீரா', 'கார்த்திக்']).map((m) => m.who), ['கார்த்திக்']);
  assert.ok(got.every((l) => !l.changed));
});
test('scenes are cut where they start, even if the line numbers are odd', () => {
  const book = `TITLE\n\n${SCRIPT}\n\nEXT. PLATFORM - LATER\n\nSANA\nKyun?`;
  assert.ok(hasScenes(book) && !hasScenes(SCRIPT));
  const n = book.split('\n').indexOf('EXT. PLATFORM - LATER') + 1;
  const s = cut(book, { scenes: [{ title: 'A', first_line: 3, people: [], summary: '' }, { title: 'B', first_line: n, people: [], summary: '' }, { title: 'C', first_line: 9999, people: [], summary: '' }] });
  assert.ok(s[0].text.startsWith('TITLE') && !s[0].text.includes('PLATFORM') && s[1].text.startsWith('EXT.'));
});
test('long speeches are split without losing words', () => {
  const speech = 'This is a sentence that goes on for a while. '.repeat(20).trim();
  assert.ok(parts(speech).length > 1 && parts(speech).every((p) => p.length <= 300));
  assert.equal(parts(speech).join(' '), speech);
});
test('every language has a man and a woman, and a big cast still sounds different', () => {
  for (const lang of Object.keys(LANGS)) {
    assert.ok(VOICES[lang][0].length && VOICES[lang][1].length, lang);
    const c = castFor(lang, [person('a'), person('b'), person('c'), person('d')]).map((x) => x.speaker + x.pitch);
    assert.equal(new Set(c).size, 4, lang);
  }
});
test('pages and recordings become plain script text', () => {
  const block = (text, reading_order, layout_tag = 'paragraph') => ({ text, reading_order, layout_tag });
  assert.equal(pagesToText({ documents: [{ pages: [{ blocks: [block('சரி ?', 2), block('மீரா', 1), block('12', 3, 'page-number')] }] }] }), 'மீரா\n\nசரி?');
  const e = (speaker_id, transcript) => ({ speaker_id, transcript });
  assert.equal(soundToText({ diarized_transcript: { entries: [e('7', 'Hi.'), e('7', 'You there?'), e('2', 'Yes.')] } }), 'SPEAKER 1: Hi. You there?\n\nSPEAKER 2: Yes.');
});
test('a whisper keeps its length and has no gaps or bad numbers', () => {
  const tone = Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 24000 * 2 * Math.PI * 1000) * 0.5);
  const w = whisper(tone);
  assert.ok(w.length === tone.length && w.every(Number.isFinite));
  assert.ok(Math.sqrt(w.reduce((s, x) => s + x * x, 0) / w.length) > 0.02);
});
test('the server refuses other sites, odd voices, odd files and bad job names', async () => {
  const env = { SARVAM_API_KEY: 'none' };
  const go = (path, body, headers = {}) => handle(new Request(`http://localhost${path}`, { method: 'POST', body, headers: { 'content-length': '50', ...headers } }), env);
  assert.equal((await go('/api/voice', '{}', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await go('/api/voice', JSON.stringify({ text: 'hi', lang: 'hi-IN', speaker: 'nobody' }))).status, 400);
  assert.equal((await go('/api/understand', JSON.stringify({ text: ' ' }))).status, 400);
  assert.equal((await go('/api/understand', JSON.stringify({ text: 'a'.repeat(17000) }))).status, 413);
  const f = new FormData(); f.set('file', new File(['x'], 'a.exe'));
  assert.equal((await go('/api/read', f)).status, 415);
  assert.equal((await handle(new Request('http://localhost/api/read/pages/..%2Fx'), env)).status, 404);
});
test('the cast speaks at one steady pace whatever the feeling, and old voices are replaced', () => {
  const scene = { lang: 'hi-IN', cast: { a: { speaker: 'ashok_hi_character', pace: 1 }, b: { speaker: 'kavya_hi_conversational', pace: 1 } } };
  const ask = (who, feel) => request(scene, { who, feel }, 'हाँ');
  assert.deepEqual(ask('b', 'angry'), ask('b', 'afraid'));
  assert.equal(ask('b').speaker, 'kavya_hi_conversational');
  assert.ok(VOICES['hi-IN'][0].includes(ask('a').speaker));
});
