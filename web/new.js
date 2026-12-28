// Bringing your own scene: choose files, let the AI read them, then check its work before rehearsing.
import { $, make, FEELINGS, send } from './ui.js';
import { build, cut, hasScenes } from './build.js';
import { LANGS, VOICES, stillHere } from './voices.js';
import { request, speak } from './clips.js';
import { saveMine } from './mine.js';
import { toWav } from './wav.js';
import { needsSounds } from './say.js';

const LONGEST = 600; // seconds of recording
const MEDIA = /\.(mp3|m4a|aac|wav|ogg|opus|webm|mp4|mov|m4v|3gp)$/i, PLAIN = /\.(txt|fountain|md)$/i;
const steps = ['bring', 'reading', 'choose', 'check'];
const show = (id) => { for (const s of steps) $(s).hidden = s !== id; scrollTo({ top: 0, behavior: 'instant' }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let files = [], media = null, finished = () => {}, ticket = 0;

for (const [code, [name, native]] of Object.entries(LANGS)) $('scriptlang').append(make('option', { value: code, textContent: name === native ? name : `${name} (${native})` }));

/** Opens the upload screen, or the check screen for a scene that is already saved. */
export function openNew(done, scene) {
  finished = done;
  ticket++;
  if (scene) { media = scene.media ?? null; drawCheck(structuredClone(scene), []); return; }
  files = []; media = null;
  $('bringform').reset();
  drawFiles();
  $('bringproblem').textContent = '';
  show('bring');
}

// ---- Choosing ----

function take(list) {
  for (const f of list) {
    const isMedia = MEDIA.test(f.name) || /^(audio|video)\//.test(f.type);
    files = [...files.filter((x) => x.isMedia !== isMedia), { f, isMedia }]; // one script and one recording
  }
  drawFiles();
}
function drawFiles() {
  $('picked').replaceChildren(...files.map((x) => {
    const b = make('button', { type: 'button', textContent: 'Remove' });
    b.onclick = () => { files = files.filter((y) => y !== x); drawFiles(); };
    return make('li', {}, make('b', { textContent: x.f.name }), make('span', { textContent: x.isMedia ? 'Scene recording' : 'Script' }), b);
  }));
  $('people').hidden = !(files.length === 1 && files[0].isMedia && !$('paste').value.trim());
}
$('files').onchange = (e) => { take(e.target.files); e.target.value = ''; };
$('paste').oninput = drawFiles;
const drop = $('drop');
for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); });
for (const t of ['dragleave', 'drop']) drop.addEventListener(t, () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); take(e.dataTransfer.files); });

$('bringform').onsubmit = async (e) => {
  e.preventDefault();
  const mine = ++ticket, still = () => mine === ticket;
  const script = files.find((x) => !x.isMedia)?.f, recording = files.find((x) => x.isMedia)?.f, pasted = $('paste').value.trim();
  $('bringproblem').textContent = '';
  if (!script && !recording && !pasted) { $('bringproblem').textContent = 'Choose a file or paste your script first.'; return; }
  const lang = $('scriptlang').value || undefined;
  media = recording ?? null;
  show('reading');
  try {
    let text = pasted, heard = false;
    if (!text && script && PLAIN.test(script.name)) text = await script.text();
    else if (!text) {
      let file = script;
      if (!file) { step('Taking the sound out of your recording'); file = await soundOf(recording); heard = true; }
      step(heard ? 'Listening for who says what. This usually takes one to two minutes.' : 'Reading the pages');
      const read = async (more) => {
        const { job } = await send('api/read', { file, lang: lang ?? '', people: heard ? $('count').value : '', ...more });
        for (let n = 0; still(); n++) {
          await sleep(heard ? 4000 : 2000);
          const r = await answer(await fetch(`api/read/${job}`).catch(() => null), n < 200);
          if (r?.done) return r.text;
          if (n > 200) throw new Error('That took too long. Try a shorter part.');
        }
      };
      text = await read();
      // The text stored inside a PDF is often scrambled for Indian scripts, though the page looks right. So look at the page.
      if (still() && /\.pdf$/i.test(file.name) && needsSounds(text)) text = (await read({ look: '1' }).catch(() => '')) || text;
    }
    if (!still()) return;
    text = text.replace(/\r\n?/g, '\n').trim();
    if (!text) throw new Error(heard ? 'No speech was found in that recording.' : 'No words were found in that file.');
    if (!heard && hasScenes(text)) {
      step('Finding the scenes');
      const found = cut(text, await ask('outline', { text }));
      if (!still()) return;
      if (found.length > 1) return drawChoose(found, (s) => understand(s.text, { lang, heard }, still));
      if (found.length) text = found[0].text;
    }
    await understand(text, { lang, heard }, still);
  } catch (err) { if (still()) fail(err); }
};
const step = (t) => { $('doing').textContent = t; };
const fail = (err) => { $('bringproblem').textContent = err.message; show('bring'); };

/** Reads a reply. With `patient`, a hiccup while waiting for a job is not the end of it. */
async function answer(res, patient) {
  const out = await res?.json().catch(() => null);
  if (res?.ok) return out;
  if (patient && (!res || res.status === 429 || res.status === 502)) return null;
  throw new Error(out?.error ?? 'No connection. Try again.');
}
const ask = async (what, body) => answer(await fetch(`api/${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null));

async function soundOf(file) {
  let b;
  try { b = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await file.arrayBuffer()); } catch { throw new Error('The sound in that recording could not be opened. Try an MP4 or MP3 file.'); }
  if (b.duration > LONGEST) throw new Error('That recording is over 10 minutes. Cut it down to your scene first.');
  const one = b.getChannelData(0), two = b.numberOfChannels > 1 ? b.getChannelData(1) : one;
  return new File([toWav([two === one ? one : one.map((x, i) => (x + two[i]) / 2)], b.sampleRate)], 'scene.wav', { type: 'audio/wav' });
}

function drawChoose(found, go) {
  $('found').replaceChildren(...found.map((s) => {
    const b = make('button', { type: 'button' }, make('b', { textContent: s.title }), make('span', { textContent: s.summary }), make('small', { textContent: s.people.join(', ') }));
    b.onclick = () => go(s).catch(fail);
    return make('li', {}, b);
  }));
  show('choose');
}

async function understand(text, options, still) {
  show('reading');
  step('Working out the roles, the lines and what each one means');
  const ai = await ask('understand', { text });
  if (!still()) return;
  const { scene, missing } = build(ai, text, options);
  drawCheck(scene, missing, options.heard);
}

// ---- Checking ----

let sound = null;
function drawCheck(scene, missing, heard = false) {
  const problem = $('checkproblem');
  problem.textContent = '';
  const doubts = scene.lines.filter((l) => l.changed).length + missing.length;
  $('checklead').textContent = doubts
    ? `Look at the ${doubts === 1 ? 'marked line' : `${doubts} marked lines`} first: ${doubts === 1 ? "it doesn't" : "they don't"} match your script exactly.`
    : heard ? 'This was worked out by listening, so check who says what, and the words.' : 'Every line below was found word for word in your script. Change anything you like.';
  $('newtitle').value = scene.title;
  $('newtitle').oninput = () => { if (scene.titleEn === scene.title) scene.titleEn = $('newtitle').value; scene.title = $('newtitle').value; };
  $('newsetup').value = scene.setup;
  $('newsetup').oninput = () => { scene.setup = $('newsetup').value; };

  const drawCast = () => $('castlist').replaceChildren(...Object.entries(scene.roles).map(([id, r]) => {
    const name = make('input', { value: r.name, maxLength: 60, ariaLabel: 'Name' });
    name.oninput = () => { if (r.nameEn === r.name) r.nameEn = name.value; r.name = name.value; for (const o of document.querySelectorAll(`#newlines option[value="${id}"]`)) o.textContent = name.value; };
    const voice = make('select', { ariaLabel: `Voice for ${r.nameEn}` }, ...VOICES[scene.lang].map((all, g) => { const o = make('optgroup', { label: g ? 'Women' : 'Men' }); o.append(...all.map((v) => make('option', { value: v, textContent: v[0].toUpperCase() + v.split('_')[0].slice(1) }))); return o; }));
    voice.value = scene.cast[id].speaker = stillHere(scene.lang, scene.cast[id].speaker);
    voice.onchange = () => { scene.cast[id].speaker = voice.value; };
    const hear = make('button', { type: 'button', textContent: 'Hear this voice' });
    hear.onclick = async () => {
      const line = scene.lines.find((l) => l.who === id);
      if (!line) return;
      hear.disabled = true;
      sound?.pause();
      try { sound = new Audio(URL.createObjectURL(new Blob([await speak(request(scene, line, line.spoken ?? line.text))], { type: 'audio/mpeg' }))); await sound.play(); } catch (err) { problem.textContent = err.message; }
      hear.disabled = false;
    };
    return make('li', {}, name, voice, hear);
  }));

  const drawLines = () => $('newlines').replaceChildren(...scene.lines.flatMap((l, i) => {
    const who = make('select', { ariaLabel: 'Who says this' }, ...Object.entries(scene.roles).map(([id, r]) => make('option', { value: id, textContent: r.name })));
    who.value = l.who;
    who.onchange = () => { l.who = who.value; };
    const text = make('textarea', { value: l.text, rows: Math.max(1, Math.ceil(l.text.length / 48)), maxLength: 600, ariaLabel: 'Line', lang: scene.lang });
    // Edited words are said and checked as typed, since the old reading no longer fits them.
    text.oninput = () => { l.text = text.value; delete l.spoken; delete l.roman; if (l.changed) { delete l.changed; li.classList.remove('doubt'); } };
    const feel = make('select', { ariaLabel: 'Feeling' }, ...Object.entries(FEELINGS).map(([k, n]) => make('option', { value: k, textContent: n })));
    feel.value = l.feel;
    feel.onchange = () => { l.feel = feel.value; };
    const gone = make('button', { type: 'button', textContent: 'Delete' });
    gone.onclick = () => { scene.lines.splice(i, 1); drawLines(); };
    const add = make('button', { type: 'button', textContent: 'Add a line below' });
    add.onclick = () => { scene.lines.splice(i + 1, 0, { who: Object.keys(scene.roles).find((r) => r !== l.who) ?? l.who, text: '', en: '', feel: 'calm', wait: 3.5, note: '' }); drawLines(); $('newlines').children[i + 1].querySelector('textarea').focus(); };
    const li = make('li', { className: l.changed ? 'doubt' : '' }, who, make('div', {}, text, ...(l.changed ? [make('p', { textContent: "These exact words aren't in your script. Correct them here if needed." })] : []), make('small', { textContent: l.en })), feel, make('div', { className: 'tools' }, add, gone));
    return [li];
  }));

  const drawMissing = () => {
    $('left').hidden = !missing.length;
    $('leftlist').replaceChildren(...missing.map((m) => {
      const add = make('button', { type: 'button', textContent: 'Add it' }), skip = make('button', { type: 'button', textContent: 'Not a line' });
      add.onclick = () => {
        const at = scene.lines.findLastIndex((l) => l.row !== undefined && l.row < m.row) + 1;
        scene.lines.splice(at, 0, { who: m.who, text: m.text, en: '', feel: 'calm', wait: 3.5, note: '', row: m.row });
        missing = missing.filter((x) => x !== m);
        drawMissing(); drawLines();
        $('newlines').children[at].scrollIntoView({ block: 'center' });
      };
      skip.onclick = () => { missing = missing.filter((x) => x !== m); drawMissing(); };
      return make('li', {}, make('p', { lang: scene.lang, textContent: `${m.name}: ${m.text}` }), make('div', { className: 'tools' }, add, skip));
    }));
  };
  drawCast(); drawLines(); drawMissing();

  $('checkform').onsubmit = async (e) => {
    e.preventDefault();
    const lines = scene.lines.filter((l) => /[\p{L}\p{N}]/u.test(l.text)).map(({ changed, row, ...l }) => ({ ...l, text: l.text.trim() }));
    if (!lines.length) { problem.textContent = 'The scene needs at least one line.'; return; }
    const speaking = Object.keys(scene.roles).filter((id) => lines.some((l) => l.who === id));
    const keep = (o) => Object.fromEntries(speaking.map((id) => [id, o[id]]));
    const ready = { ...scene, title: scene.title.trim() || 'My scene', titleEn: scene.titleEn.trim() || scene.title, lines, roles: keep(scene.roles), cast: keep(scene.cast), at: scene.at ?? Date.now(), ...(media && { media }) };
    try { await saveMine(ready); } catch (err) { problem.textContent = err.message; return; }
    sound?.pause();
    finished(ready);
  };
  show('check');
}
