// Turns the AI's reading of a script into a scene, and checks that reading against the script itself.
// The AI can drop or reword a line. An actor who learns the wrong words is worse off than one with no app.
import { words } from './match.js';
import { LANGS, VOICES } from './voices.js';
import { FEELINGS } from './feelings.js';

const LONGEST = 280; // characters in one go, so a speech fits in what can be checked at once
const HEADING = /^\W*(?:\d+\w?[.)]?\s+)?(?:INT|EXT|I\/E|SCENE|दृश्य|காட்சி|సన్నివేశం|দৃশ্য|ದೃಶ್ಯ|രംഗം|દ્રશ્ય|ਦ੍ਰਿਸ਼|ଦୃଶ୍ୟ)(?=[\s.:/\d-]|$)/iu;
const plain = (s) => words(s).join(' ');
const unbracket = (s) => s.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
/** Scripts put names in capitals. RAGHU becomes Raghu. */
const named = (s) => { const t = unbracket(s).trim(); return /^[^a-z]*[A-Z]{2}[^a-z]*$/.test(t) ? t.toLowerCase().replace(/(^|[\s.-])[a-z]/g, (c) => c.toUpperCase()) : t; };
const letters = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => String.fromCharCode(97 + n % 26)).join('');

export const hasScenes = (text) => text.length > 8000 || text.split('\n').filter((l) => HEADING.test(l)).length > 1;

/** Cuts a script into its scenes using the line numbers the AI gave. */
export function cut(text, outline) {
  const rows = text.split('\n');
  const starts = outline.scenes.map((s) => ({ ...s, at: Math.min(rows.length, Math.max(1, s.first_line)) - 1 })).sort((a, b) => a.at - b.at)
    .filter((s, n, all) => !n || s.at > all[n - 1].at);
  return starts.map((s, n) => ({ title: s.title, people: s.people, summary: s.summary, text: rows.slice(n ? s.at : 0, starts[n + 1]?.at).join('\n').trim() }));
}

/** Spoken rows in the usual layouts: a name on its own line above the words, or "Name: words". */
export function spokenRows(source, names) {
  const known = new Set(names.map(plain).filter(Boolean)), rows = [];
  let who = null, started = false;
  source.split('\n').forEach((raw, n) => {
    const row = raw.replace(/^[\s#*_>-]+|[\s*_]+$/g, ''), bare = unbracket(row).replace(/[\s:]+$/, '').trim();
    if (!row) { if (started) who = null; return; }
    if (HEADING.test(row)) { who = null; return; }
    const colon = /^([^:：]{1,40})[:：]\s*(.+)$/.exec(row);
    if (known.has(plain(bare)) || (/^[A-Z][A-Z .'’]{1,30}$/.test(bare) && !HEADING.test(bare) && !/:$/.test(row))) { who = bare; started = false; return; }
    if (colon && known.has(plain(unbracket(colon[1])))) { who = unbracket(colon[1]).trim(); started = true; rows.push({ n, who, text: colon[2] }); return; }
    if (who && words(unbracket(row)).length) { started = true; rows.push({ n, who, text: row }); }
  });
  return rows;
}

/** Marks lines whose words are not in the script as `changed`, and returns spoken rows no line covers. */
export function check(lines, source, names) {
  const bag = source.split('\n').flatMap((row, n) => words(unbracket(row)).map((w) => ({ w, n, used: false })));
  let at = 0;
  const find = (want, from) => {
    for (let i = from; i < bag.length; i++) {
      if (bag[i].w !== want[0]) continue;
      // A page break or "(CONT'D)" may sit inside a speech, so allow a small gap.
      const path = [i];
      for (let k = 1, j = i + 1; k < want.length; k++, j++) {
        const end = Math.min(bag.length, j + 6);
        while (j < end && bag[j].w !== want[k]) j++;
        if (j >= end) break;
        path.push(j);
      }
      if (path.length === want.length) return path;
    }
    return null;
  };
  for (const l of lines) {
    const want = words(unbracket(l.text)), path = want.length ? find(want, at) ?? find(want, 0) : null;
    l.changed = !path;
    if (!path) continue;
    path.forEach((i) => { bag[i].used = true; });
    at = path.at(-1) + 1;
    l.row = bag[path[0]].n;
  }
  const missing = spokenRows(source, names).filter((r) => {
    const mine = bag.filter((b) => b.n === r.n), want = words(unbracket(r.text));
    const said = mine.slice(-want.length);
    return said.length && said.filter((b) => b.used).length < said.length * 0.6;
  });
  // Reworded lines explain rows that look missing, so say it once: next to the reworded line.
  return missing.map((r) => ({ who: r.who, text: unbracket(r.text).trim(), row: r.n }));
}

/** Long speeches are rehearsed in parts, cut where a sentence ends. */
export function parts(text) {
  if (text.length <= LONGEST) return [text];
  const out = [''];
  for (const s of text.match(/[^.!?।॥…]+[.!?।॥…]*\s*/gu) ?? [text]) {
    if (out.at(-1) && (out.at(-1) + s).length > LONGEST) out.push('');
    out[out.length - 1] += s;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

export function castFor(lang, people) {
  const used = [0, 0];
  let turn = 0;
  return people.map((p) => {
    const g = p.voice === 'woman' ? 1 : p.voice === 'man' ? 0 : turn++ % 2;
    const all = VOICES[lang][g], n = used[g]++, again = Math.floor(n / all.length);
    // More characters than voices: the same voice, moved up or down enough to tell apart.
    const pitch = p.age === 'child' ? 0.15 : again ? (again % 2 ? -0.1 : 0.1) : 0;
    return { speaker: all[n % all.length], pace: p.age === 'old' ? 0.95 : 1, pitch };
  });
}

/** Returns { scene, missing }. Throws when there is nothing to rehearse. */
export function build(ai, source, { lang: chosen, heard = false } = {}) {
  const lang = chosen ?? ai.language;
  if (!LANGS[lang]) throw new Error("The cast can't speak this script's language yet. It speaks Hindi, Tamil, Telugu, Bengali, Marathi, Kannada, Malayalam, Gujarati, Punjabi, Odia and English.");
  const key = new Map(), roles = {}, people = [];
  const add = (p) => {
    const k = plain(unbracket(p.name));
    if (!k || key.has(k)) return key.get(k);
    const id = `r${letters().slice(0, 5)}`;
    key.set(k, id);
    people.push(p);
    roles[id] = { name: named(p.name), nameEn: named(p.name_english || p.name), about: p.about ?? '', wants: p.wants ?? '' };
    return id;
  };
  ai.people.forEach(add);
  const said = ai.lines.filter((l) => words(l.text).length);
  const missing = check(said, source, ai.people.map((p) => p.name));
  const lines = said.flatMap((l) => {
    const who = add({ name: l.person, name_english: l.person, voice: 'unknown' });
    if (!who) return [];
    // Roman-letter Hindi and the like is spoken and checked in its own script, but shown as the actor wrote it.
    const roman = lang !== 'en-IN' && !/[^\P{L}\p{Script=Latin}]/u.test(l.text) && /[^\P{L}\p{Script=Latin}]/u.test(l.native);
    const pieces = roman ? [l.text] : parts(l.text);
    return pieces.map((text, n) => ({
      who, text, ...(roman && { spoken: l.native }), en: lang === 'en-IN' ? '' : pieces.length > 1 ? (n ? '' : l.english) : l.english,
      feel: FEELINGS[l.feeling] ? l.feeling : 'calm', wait: l.pause_before && !n ? 5 : 3.5, note: n ? '' : l.direction,
      ...(l.changed && !heard && { changed: true }), row: l.row,
    }));
  }).slice(0, 200);
  if (!lines.length) throw new Error('No spoken lines were found in that. Is it a script?');
  // Whoever is mentioned but never speaks can't be played.
  const cast = castFor(lang, people), ids = Object.keys(roles);
  const speaking = ids.filter((id) => lines.some((l) => l.who === id));
  const scene = {
    id: `my${letters()}`, mine: true, title: ai.title || 'My scene', titleEn: ai.title_english || ai.title, lang, language: LANGS[lang][0], genre: ai.kind || 'Scene', setup: ai.setup,
    roles: Object.fromEntries(speaking.map((id) => [id, roles[id]])), cast: Object.fromEntries(speaking.map((id) => [id, cast[ids.indexOf(id)]])), lines,
  };
  return { scene, missing: heard ? [] : missing.map((m) => ({ ...m, who: key.get(plain(m.who)) && scene.roles[key.get(plain(m.who))] ? key.get(plain(m.who)) : speaking[0], name: m.who })) };
}
