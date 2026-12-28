// How each word sounds, in English letters, so an actor can say a line in a script they can't read.
// The AI spells words the way people say them. It can also slip, so every word is checked against
// the plain letter-by-letter spelling made here, which is used instead when the two disagree.

const VOWEL = { 5: 'a', 6: 'aa', 7: 'i', 8: 'ee', 9: 'u', 10: 'oo', 11: 'ri', 13: 'e', 14: 'e', 15: 'e', 16: 'ai', 17: 'o', 18: 'o', 19: 'o', 20: 'au' };
const SIGN = { 62: 'aa', 63: 'i', 64: 'ee', 65: 'u', 66: 'oo', 67: 'ri', 69: 'e', 70: 'e', 71: 'e', 72: 'ai', 73: 'o', 74: 'o', 75: 'o', 76: 'au' };
const SOUND = 'k kh g gh ng ch chh j jh ny t th d dh n t th d dh n n p ph b bh m y r r l l zh v sh sh s h'.split(' '); // from 21 on
const DOTTED = { 28: 'z', 33: 'r', 34: 'rh', 43: 'f', 47: 'y' }; // letters that change with a dot below
const FINAL = { 122: 'n', 123: 'n', 124: 'r', 125: 'l', 126: 'l', 127: 'k' }; // Malayalam letters with no vowel
const DROPS = /^(hi|mr|gu|pa|bn)/, SOUTH = /^(ta|te|kn|ml)/;
// Tamil writes one letter for two sounds and leaves it to the reader.
const SOFT = { k: 'g', t: 'd', th: 'dh', p: 'b' };

/** One word, letter by letter. The scripts of India share one layout, so one table reads them all. */
export function spell(word, lang) {
  const all = [];
  let double = false;
  const put = (c, v, own = false, n = 0) => { all.push({ c: double ? c[0] + c : c, v, own, n }); double = false; };
  for (const ch of word.normalize('NFC')) {
    const code = ch.codePointAt(0), last = all.at(-1);
    if (code < 0x900 || code > 0xd7f) { if (/[\p{L}\p{N}]/u.test(ch)) put('', ch); continue; }
    const n = code & 127;
    if (VOWEL[n]) put('', VOWEL[n]);
    else if (n >= 21 && n <= 57) {
      let c = SOUND[n - 21];
      if (SOUTH.test(lang)) c = { 36: 'th', 38: 'd' }[n] ?? c;
      if (/^(bn|od)/.test(lang) && n === 47) c = last?.cut ? last.c : 'j'; // joined below another letter it doubles that one
      if (/^ta/.test(lang) && n === 49) c = 'r';
      put(c, /^bn/.test(lang) ? 'o' : 'a', true, n);
    } else if (n === 95) put('y', /^bn/.test(lang) ? 'o' : 'a', true);
    else if (n === 92 || n === 93) put(n === 92 ? 'r' : 'rh', /^bn/.test(lang) ? 'o' : 'a', true);
    else if (FINAL[n] && /^ml/.test(lang)) put(FINAL[n], '');
    else if (n === 113 && /^pa/.test(lang)) double = true;
    else if (n === 113) put('w', 'a', true);
    else if (n >= 102 && n <= 111) put('', String(n - 102));
    else if (!last) continue;
    else if (n === 60) last.c = DOTTED[last.n] ?? last.c;
    else if (SIGN[n]) { last.v = SIGN[n]; last.own = false; }
    else if (n === 77) { last.v = ''; last.own = false; last.cut = true; }
    else if (n === 1 || n === 2 || n === 112) last.nasal = true;
  }
  if (/^ta/.test(lang)) all.forEach((u, i) => {
    const before = all[i - 1], after = all[i + 1];
    if (!before) { if (u.c === 'ch' && !u.cut) u.c = 's'; return; }
    if (before.c === u.c && before.cut) return;            // doubled: stays hard
    if (u.cut && after?.c === u.c) return;
    if (SOFT[u.c] && !u.cut && (before.v || /^(n|m|ng|ny)$/.test(before.c))) u.soft = SOFT[u.c];
    if (u.c === 'ch' && !u.cut) u.soft = before.c === 'ny' ? 'j' : before.v ? 's' : 'ch';
  });
  for (const u of all) if (u.soft) u.c = u.soft;
  if (DROPS.test(lang) && all.length > 1) {
    const end = all.at(-1);
    if (end.own && !end.nasal && all.at(-2).v) end.v = '';
    if (!/^bn/.test(lang)) for (let i = all.length - 2; i > 0; i--) if (all[i].own && !all[i].nasal && all[i - 1].v && all[i + 1].v && all[i + 1].c) all[i].v = '';
  }
  if (/^ml/.test(lang) && all.at(-1)?.cut) all.at(-1).v = 'u';
  return all.map((u, i) => {
    const next = all[i + 1]?.c, v = u.v === 'aa' && !next && !u.nasal ? 'a' : u.v;
    return u.c + v + (u.nasal ? (next ? /^[pbm]/.test(next) : /^(te|kn|ml)/.test(lang)) ? 'm' : 'n' : '');
  }).join('').replace(/ngg/g, 'ng');
}

/** Only the consonants, and only roughly: enough to tell one word from another in any spelling. */
const bones = (s) => s.toLowerCase().replace(/zh/g, 'r').replace(/ck/g, 'k').replace(/chh?|sh|[jzs]/g, 's').replace(/x/g, 'ks').replace(/[kgcq]/g, 'k').replace(/[td]/g, 't')
  .replace(/[pbfvw]/g, 'p').replace(/[mn]/g, 'n').replace(/l/g, 'r').replace(/[^kstpnr]/g, '').replace(/(.)\1+/g, '$1');
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce((out, up, j) => (out.push(j ? Math.min(up + 1, out[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])) : i), out), []);
  return row[b.length];
}
const FOREIGN = /[^\P{L}\p{Script=Latin}]/u;
const tidy = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9'’ -]/g, '').trim().replace(/\s+/g, '-');

/** Is this a believable spelling of that word? */
export function fits(word, sound, lang) {
  sound = tidy(sound ?? '');
  if (!sound || sound.length > word.length * 4 + 4) return false;
  if (!FOREIGN.test(word)) return true;
  const plain = spell(word, lang);
  // Two sounds people spell either way: the light nasal in हैं, and the flapped letter in चढ़ाई.
  const nasal = /[\u0901\u0902\u0981\u0982\u0a01\u0a02\u0a70\u0a81\u0a82\u0b01\u0b02]/.test(word), flap = /[\u093c\u09bc\u09dc\u09dd\u0a5c\u0b3c\u0b5c\u0b5d]/.test(word);
  const loose = (s) => { let x = bones(s); if (nasal) x = x.replace(/n/g, ''); if (flap) x = x.replace(/r/g, 't'); return x.replace(/(.)\1+/g, '$1'); };
  const a = loose(plain), b = loose(sound);
  if (SOUTH.test(lang) && /[aeiou]$/.test(plain) && !/[aeiouy]$/i.test(sound)) return false; // the last vowel is always said
  // One consonant may come or go, as sounds do in quick speech. One may not turn into another.
  return a === b || (a.length !== b.length && apart(a, b) <= 1 && a.length + b.length > 3);
}

export const split = (text) => text.trim().split(/\s+/);
export const needsSounds = (text) => FOREIGN.test(text);

/** Words with their sounds: [['வடை', 'vadai'], ...]. A word already in English letters gets none. */
export function sounds(text, roman, lang) {
  const w = split(text), r = roman ? split(roman) : [];
  return w.map((word, i) => [word, !FOREIGN.test(word) ? '' : (r.length === w.length && tidy(r[i])) || spell(word, lang)]);
}

/** Turns the AI's answer for one line into a spelling with exactly one part for each word. */
export const settle = (text, given, lang) => split(text).map((word, i) => {
  const sound = tidy(String(given?.[i] ?? ''));
  return !FOREIGN.test(word) ? word : fits(word, sound, lang) ? sound : spell(word, lang) || '-';
}).join(' ');

/** Asks for the sounds of any line in an uploaded scene that has none yet. True if something was added. */
export async function addSounds(scene) {
  const todo = scene.lines.filter((l) => !l.roman && needsSounds(l.text));
  const groups = [];
  for (let i = 0; i < todo.length; i += 25) groups.push(todo.slice(i, i + 25));
  const done = await Promise.all(groups.map(async (lines) => {
    const asked = lines.map((l) => l.text);
    const res = await fetch('api/say', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: scene.lang, lines: asked }) }).catch(() => null);
    const out = res?.ok ? await res.json().catch(() => null) : null;
    out?.lines?.forEach((roman, i) => { if (lines[i]?.text === asked[i]) lines[i].roman = roman; });
    return !!out?.lines;
  }));
  return done.some(Boolean);
}

/** A line as page elements, each word with its sound right below it. */
export function dialogue(scene, text, roman, { hit, first } = {}) {
  return sounds(text, roman, scene.lang).slice(0, first).flatMap(([word, sound], i) => {
    const w = document.createElement('span');
    w.className = `w${hit && !hit[i] ? ' no' : ''}`;
    w.append(word);
    if (sound) {
      const s = document.createElement('i');
      s.className = 'say';
      s.ariaHidden = 'true'; // a screen reader already says the word itself
      s.textContent = sound;
      w.append(s);
    }
    return [w, ' '];
  });
}
