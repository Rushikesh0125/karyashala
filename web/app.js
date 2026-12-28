import { hintOf } from './match.js';
import { Rehearsal } from './rehearsal.js';
import { warm } from './clips.js';
import { allMine, dropMine, saveMine } from './mine.js';
import { openNew } from './new.js';
import { addSounds, dialogue } from './say.js';
import { hush, playable } from './hear.js';
import { LANGS } from './voices.js';
import { $, make, art, clock, FEELINGS, loadScenes, loadTake, openDevices, sendJson, sendMedia, shared, MOST_TAKE } from './ui.js';

const samples = await loadScenes();
let mine = await allMine();
const takes = [];
let scene = samples[0], people = [], role = null, run = null, lastDemo = false, onlyLang = null;

const show = (id) => {
  for (const m of document.querySelectorAll('main')) m.hidden = m.id !== id;
  const on = { new: 'toscript', scene: 'toscript', stage: 'tostage', review: 'toreview' }[id];
  $('steps').hidden = $('langpill').hidden = !on;
  $('nav').inert = id === 'stage'; // Stop is the way out of a running scene
  for (const b of $('steps').children) { b.ariaCurrent = b.id === on ? 'step' : null; b.disabled = id === 'new' && b.id !== on; }
  if (!takes.some((t) => t.scene === scene)) $('toreview').disabled = true; else $('toreview').disabled = id === 'new';
  if (id === 'new') $('langpill').hidden = true; else $('langpill').textContent = [...new Set([LANGS[scene.lang][1], LANGS[scene.lang][0]])].join(' ');
  scrollTo({ top: 0, behavior: 'instant' });
};
const kind = (s) => `${s.language} · ${s.genre}`;
/** Puts words on the page marked with their language, so they get the right letters and the right voice in a screen reader. */
const say = (el, text, s = scene) => { el.textContent = text; el.lang = s.lang.slice(0, 2); };

function card(s) {
  const title = make('span', { className: 'title' });
  say(title, s.title, s);
  return make('li', {}, make('a', { className: 'poster', href: `#${s.id}` },
    make('div', { className: 'sheet' }, make('img', { src: art(s), alt: '' }), title),
    make('b', { textContent: s.titleEn }), make('small', { textContent: kind(s) })));
}
/** One line of a script: who, how they feel, the words with their sounds, and what it means. */
function lineItem(s, l, me, { tap } = {}) {
  const words = make('p', { className: 'words', lang: s.lang }), nodes = dialogue(s, l.text, l.roman);
  words.append(...(tap ? playable(nodes, s, l) : nodes));
  return make('li', { className: l.who === me ? 'mine' : '' },
    make('div', { className: 'who' }, make('b', { textContent: s.roles[l.who].nameEn + (l.who === me ? ' (you)' : '') }), ...(FEELINGS[l.feel] ? [make('span', { className: 'feel', textContent: FEELINGS[l.feel] })] : [])),
    words, ...[l.en === l.text ? '' : l.en, l.note].filter(Boolean).map((x) => make('small', { textContent: x })));
}
function drawPreview(s = samples.find((x) => x.id === 'talupu') ?? samples[0]) {
  const me = s.lines[1].who, tongues = [...new Set(samples.map((x) => x.lang))].filter((l) => l !== 'en-IN');
  $('previewlangs').replaceChildren(...tongues.map((l) => {
    const b = make('button', { textContent: LANGS[l][1], lang: l, title: LANGS[l][0] });
    b.setAttribute('aria-pressed', l === s.lang);
    b.onclick = () => { drawPreview(samples.find((x) => x.lang === l)); $('previewlangs').children[tongues.indexOf(l)].focus(); };
    return b;
  }));
  $('previewlink').textContent = `Rehearse “${s.titleEn}”`;
  $('previewlink').href = `#${s.id}`;
  $('previewlines').replaceChildren(...s.lines.slice(0, 3).map((l) => {
    const li = lineItem(s, l, me, { tap: l.who === me });
    li.firstElementChild.append(make('span', { className: 'part', textContent: l.who === me ? 'Your turn' : 'AI says this' }));
    return li;
  }));
}
function drawHome() {
  if (!$('previewlines').children.length) drawPreview();
  $('own').hidden = !mine.length;
  $('ownlist').replaceChildren(...mine.map(card));
  $('langs').replaceChildren(...[null, ...new Set(samples.map((x) => x.lang))].map((l) => {
    const b = make('button', { textContent: l ? LANGS[l][1] : 'All languages', title: l ? LANGS[l][0] : '' });
    b.setAttribute('aria-pressed', l === onlyLang);
    b.onclick = () => { onlyLang = l; drawHome(); };
    return b;
  }));
  $('posters').replaceChildren(...samples.filter((x) => !onlyLang || x.lang === onlyLang).map(card));
}

let original = null;
function choose(s) {
  if (scene !== s || !role) { scene = s; people = Object.keys(s.roles); role = people[0]; }
  $('art').src = art(s);
  $('manage').hidden = !s.mine;
  if (original) URL.revokeObjectURL(original);
  original = s.media ? URL.createObjectURL(s.media) : null;
  $('original').hidden = !original;
  if (original) $('source').src = original; else $('source').removeAttribute('src');
  $('kind').textContent = `${kind(s)} · ${s.lines.length} lines`;
  say($('title'), s.title);
  $('titleen').textContent = s.titleEn === s.title ? '' : s.titleEn;
  $('setup').textContent = s.setup;
  $('problem').textContent = '';
  $('roles').replaceChildren($('roles').firstElementChild, ...people.map((id) => {
    const r = s.roles[id], name = make('b');
    say(name, r.name);
    const input = make('input', { type: 'radio', name: 'role', value: id, checked: id === role });
    input.onchange = () => { role = id; drawScript(); };
    return make('label', { className: 'role' }, input, name, ...(r.name === r.nameEn ? [] : [make('i', { textContent: r.nameEn })]), make('span', { textContent: r.about }), ...(r.wants ? [make('span', { className: 'wants', textContent: `Wants ${r.wants[0].toLowerCase()}${r.wants.slice(1)}` })] : []));
  }));
  drawScript();
}
const drawScript = () => $('script').replaceChildren(...scene.lines.map((l) => lineItem(scene, l, role, { tap: true })));

/** Uploaded scenes get their pronunciations once, then keep them. Until then the app's own spelling shows. */
async function spellOut(s) {
  if (!(await addSounds(s)) || !mine.includes(s)) return; // edited or deleted meanwhile
  if (scene === s) drawScript();
  await saveMine(s).catch(() => {});
}

// The address says which scene is open, so Back works and a scene can be linked to.
function route() {
  if (run) return;
  hush();
  const id = location.hash.slice(1), s = [...mine, ...samples].find((x) => x.id === id);
  $('take').pause();
  $('source').pause();
  if (id === 'new' || id.startsWith('edit-')) {
    openNew((ready) => { mine = [ready, ...mine.filter((x) => x.id !== ready.id)]; role = null; location.hash = ready.id; }, mine.find((x) => `edit-${x.id}` === id));
    return show('new');
  }
  if (s) { choose(s); show('scene'); if (s.mine) { warm(s); spellOut(s); } return; }
  drawHome();
  show('home');
  if (id === 'mine') $('mine').scrollIntoView();
}
addEventListener('hashchange', route);

async function begin(demo) {
  hush();
  $('problem').textContent = '';
  $('source').pause();
  for (const b of ['start', 'demo', 'again']) $(b).disabled = true;
  let stream = null;
  try {
    if (demo) history.replaceState(null, '', `#${scene.id}`);
    if (!demo) stream = await openDevices($('camera').checked);
    run = new Rehearsal({ scene, role, stream, demo });
    if (scene.mine) run.addEventListener('ready', ({ detail: d }) => { $('casting').textContent = `Getting the cast ready: ${d.done} of ${d.of}`; });
    await run.prepare();
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop());
    choose(scene);
    show('scene');
    run = null;
    $('problem').textContent = e.message;
    return;
  } finally { for (const b of ['start', 'demo', 'again']) $(b).disabled = false; $('casting').textContent = ''; }

  lastDemo = demo;
  const filmed = !!stream?.getVideoTracks().length;
  const live = run;
  $('backdrop').src = art(scene, true);
  $('backdrop').hidden = filmed;
  $('mirror').hidden = !filmed;
  $('mirror').srcObject = filmed ? stream : null;
  if (filmed) $('mirror').play();
  $('nowplaying').textContent = `${scene.titleEn} · ${demo ? 'Demo' : `Take ${takes.length + 1}`}`;
  $('turn').textContent = 'Quiet on set…';
  $('beats').replaceChildren(...scene.lines.map((l) => make('li', { className: l.who === role ? 'me' : '' })));
  $('prompter').replaceChildren(...scene.lines.map((l) => lineItem(scene, l, role)));
  $('prompter').scrollTop = 0;
  $('players').replaceChildren(...people.map((id) => player(id)));
  $('wings').lang = scene.lang.slice(0, 2);
  $('pause').textContent = 'Pause';
  $('pause').disabled = $('please').disabled = true;
  $('stage').classList.remove('mine', 'paused');
  peek();
  quietWings();
  show('stage');
  follow(run);
  const take = await run.run();
  clearInterval(live.drawing);
  $('mirror').srcObject = null;
  run = null;
  if (live.again) return begin(demo);
  if (!take || !take.marks.some((m) => m.mine && m.how !== 'stopped')) { choose(scene); return show('scene'); }
  takes.push({ ...take, scene, url: URL.createObjectURL(take.blob) });
  review(takes.length - 1);
}

const letters = new Intl.Segmenter();
/** A member of the cast, with their feeling in the line they are on and their voice as it sounds. */
function player(id) {
  const r = scene.roles[id], first = scene.lines.find((l) => l.who === id);
  const name = make('b', { textContent: r.nameEn + (id === role ? ' (you)' : '') });
  const face = make('span', { className: 'face', lang: scene.lang, ariaHidden: 'true', textContent: [...letters.segment(r.name)][0]?.segment ?? '' });
  const li = make('li', { className: id === role ? 'me' : '' }, face, make('div', {}, name, make('small', { textContent: FEELINGS[first?.feel] ?? '' })),
    make('div', { className: 'wave', ariaHidden: 'true' }, ...Array.from({ length: 14 }, () => make('i'))));
  li.dataset.who = id;
  return li;
}
function quietWings() {
  $('whisper').className = '';
  $('whispertitle').textContent = 'Forgot your line?';
  $('wings').textContent = 'Go quiet or ask for it. Only you hear the whisper.';
}
/** The actor's own lines as words, or only as shapes to remember them by. */
function peek() {
  const seen = $('showlines').checked;
  $('stage').classList.toggle('blind', !seen);
  $('peek').textContent = seen ? 'Hide my lines' : 'Show my lines';
}

function follow(r) {
  const rows = [...$('prompter').children], waves = Object.fromEntries([...$('players').children].map((p) => [p.dataset.who, p]));
  let level = 0, speaker = null;
  const turn = (who, feel) => {
    speaker = who;
    for (const [id, p] of Object.entries(waves)) p.classList.toggle('on', id === who);
    if (feel) waves[who].querySelector('small').textContent = FEELINGS[feel] ?? '';
  };
  const centre = (el) => $('prompter').scrollTo({ top: el.offsetTop - ($('prompter').clientHeight - el.offsetHeight) * 0.4, behavior: 'smooth' });
  const on = (type, fn) => r.addEventListener(type, (e) => fn(e.detail));
  on('line', ({ i, mine }) => {
    const line = scene.lines[i];
    $('stage').classList.toggle('mine', mine);
    rows.forEach((x, n) => x.classList.toggle('now', n === i));
    centre(rows[i]);
    turn(line.who, line.feel);
    $('turn').textContent = mine ? 'Your line' : `${scene.roles[line.who].nameEn} is speaking`;
    $('please').disabled = !mine;
    $('pause').disabled = false;
  });
  on('heard', ({ i, hit }) => {
    const words = rows[i].querySelectorAll('.w');
    if (hit.length === words.length) words.forEach((w, n) => w.classList.toggle('hit', !!hit[n]));
  });
  on('whisper', ({ i, kind }) => {
    const { text, roman } = scene.lines[i];
    $('whispertitle').textContent = kind === 'hint' ? 'It starts with' : 'Your whole line';
    $('wings').replaceChildren(...dialogue(scene, text, roman, { first: kind === 'hint' ? hintOf(text).split(/\s+/).length : undefined }), ...(kind === 'hint' ? ['…'] : []));
    $('whisper').className = 'on';
  });
  on('lineend', ({ i, how }) => { quietWings(); rows[i].classList.add('past', how ?? 'said'); $('beats').children[i].classList.add('past', how ?? 'said'); $('please').disabled = true; });
  on('cover', ({ i }) => {
    $('stage').classList.remove('mine');
    quietWings();
    $('please').disabled = true;
    if (!scene.lines[i].cover) { turn(null); $('turn').textContent = 'The scene moves on'; return; }
    const other = people.find((p) => p !== role), { cover, coverRoman } = scene.lines[i];
    turn(other);
    $('turn').textContent = `${scene.roles[other].nameEn} covers for you`;
    const extra = lineItem(scene, { who: other, text: cover, roman: coverRoman }, role);
    extra.classList.add('extra', 'now');
    extra.querySelector('b').textContent += ' covers for you';
    rows[i].classList.remove('now');
    rows[i].after(extra);
    centre(extra);
    r.addEventListener('lineend', () => extra.classList.remove('now'), { once: true });
  });
  on('trouble', () => { $('turn').textContent = "Can't check your words right now. Carry on."; });
  on('level', (e) => { level = Math.max(level, e.level); });
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  r.drawing = setInterval(() => {
    const time = clock(Math.max(0, r.elapsed));
    $('timer').textContent = time;
    $('rec').textContent = r.paused ? 'Paused' : r.demo ? 'Demo' : `Rec ${time}`;
    const loud = r.paused ? 0 : Math.min(1, (speaker === role ? level : r.castLevel) * 7);
    $('meter').firstElementChild.style.transform = `scaleY(${speaker === role ? loud : 0})`;
    level = 0;
    if (!still) for (const [id, p] of Object.entries(waves)) {
      const wave = p.lastElementChild;
      wave.append(wave.firstElementChild);
      wave.lastElementChild.style.transform = `scaleY(${id === speaker ? Math.max(0.12, loud) : 0.12})`;
    }
  }, 70);
}

const HOW = { said: 'You had it', whispered: 'After a whisper', covered: 'Missed', stopped: 'Scene stopped here' };

function review(n) {
  const t = takes[n], { scene } = t, mine = t.marks.filter((m) => m.mine);
  const clean = mine.filter((m) => m.how === 'said').length;
  $('takeinfo').textContent = `${scene.titleEn} · ${t.demo ? 'Demo take' : `Take ${n + 1}`} as ${scene.roles[t.role].nameEn}`;
  $('verdict').textContent = `${clean} of ${mine.length} lines without help${t.complete ? '' : ', stopped early'}`;
  const v = $('take');
  v.poster = art(scene, true);
  loadTake(v, t.url);
  $('results').replaceChildren(...mine.map((m) => {
    const b = make('button', { className: m.how }, make('span', { textContent: clock(m.start) }),
      make('span', { lang: scene.lang }, ...dialogue(scene, scene.lines[m.i].text, scene.lines[m.i].roman)),
      make('small', { textContent: m.unchecked ? 'Not checked: no connection' : HOW[m.how] }));
    b.onclick = () => { v.currentTime = Math.max(0, m.start - 0.3); v.play(); };
    return make('li', {}, b);
  }));
  $('save').href = t.url;
  $('save').download = `${scene.id}-take-${n + 1}.${t.blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
  $('takes').replaceChildren(...(takes.length < 2 ? [] : takes.map((x, k) => {
    const b = make('button', { textContent: `${x.demo ? 'Demo' : 'Take'} ${k + 1}` });
    b.setAttribute('aria-pressed', k === n);
    b.onclick = () => review(k);
    return b;
  })));
  drawSharing(t);
  show('review');
}

// Sharing one take with a friend or coach. Nothing leaves this browser until the button is pressed.
function drawSharing(t) {
  const { scene } = t;
  const able = t.marks.filter((m) => m.mine && (m.how === 'said' || m.how === 'whispered'));
  $('sharing').hidden = !able.length;
  $('shareform').hidden = !!t.link;
  $('linkbox').hidden = !t.link;
  $('shareproblem').textContent = '';
  if (t.link) { $('link').value = t.link; $('tofeedback').href = `feedback.html#${t.id}`; }
  // Suggest up to three lines with different feelings, longest first since they show more. The actor can change them.
  const picked = new Set(), used = new Set();
  for (const m of able.toSorted((a, b) => scene.lines[b.i].text.length - scene.lines[a.i].text.length)) { const f = scene.lines[m.i].feel; if (picked.size < 3 && !used.has(f)) { picked.add(m.i); used.add(f); } }
  $('aims').replaceChildren(...able.map((m) => {
    const line = scene.lines[m.i];
    const pick = make('select', {}, make('option', { value: '', textContent: "Don't ask about this line" }),
      ...Object.entries(FEELINGS).map(([k, name]) => make('option', { value: k, textContent: name })));
    pick.dataset.line = m.i;
    pick.value = picked.has(m.i) ? line.feel : '';
    return make('label', {}, make('span', { lang: scene.lang }, ...dialogue(scene, line.text, line.roman)), pick);
  }));
  $('shareform').onsubmit = async (e) => {
    e.preventDefault();
    const aims = Object.fromEntries([...$('aims').querySelectorAll('select')].filter((s) => s.value).map((s) => [s.dataset.line, s.value]));
    if (!Object.keys(aims).length) { $('shareproblem').textContent = 'Choose a feeling for at least one line.'; return; }
    const { media, setup, ...script } = scene;
    const info = { ...(scene.mine && { script }), scene: scene.id, role: t.role, name: $('actor').value, question: $('ask').value, aims, marks: able.map(({ i, start, end }) => ({ i, start, end })) };
    $('sharebutton').disabled = true;
    $('sharebutton').textContent = 'Uploading…';
    try {
      if (t.blob.size > MOST_TAKE) throw new Error('This take is too long to share. Save it to your device instead, or do a shorter take.');
      const { id, key, expires } = await sendJson('api/takes', { ...info, type: t.blob.type });
      await sendMedia(`api/takes/${id}/video`, t.blob, { method: 'PUT', headers: { 'x-owner-key': key } });
      shared.add({ id, key, expires, title: scene.titleEn, scene: scene.id, role: t.role, at: Date.now() });
      t.id = id;
      t.link = new URL(`watch.html#${id}`, location.href).href;
      drawShared();
      drawSharing(t);
    } catch (err) { $('shareproblem').textContent = err.message; }
    $('sharebutton').disabled = false;
    $('sharebutton').textContent = 'Upload and make a link';
  };
}
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2000); }
  catch { $('link').select(); }
};
$('localonly').hidden = !['localhost', '127.0.0.1'].includes(location.hostname);

function drawShared() {
  const list = shared.all().filter((t) => t.expires > Date.now());
  $('mine').hidden = $('minelink').hidden = !list.length;
  $('sharedlist').replaceChildren(...list.map((t) => make('li', {}, make('a', { href: `feedback.html#${t.id}`,
    textContent: `${t.title ?? samples.find((s) => s.id === (t.scene ?? 'chaabi'))?.titleEn ?? 'Take'}, shared ${new Date(t.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` }))));
}
drawShared();

$('start').onclick = () => begin(false);
$('demo').onclick = () => begin(true);
$('again').onclick = () => { $('take').pause(); begin(lastDemo); };
route();
$('back').onclick = () => { $('take').pause(); choose(scene); show('scene'); };
$('edit').onclick = () => { location.hash = `edit-${scene.id}`; };
$('remove').onclick = async () => {
  if (!confirm(`Delete "${scene.titleEn}" from this browser? This cannot be undone.`)) return;
  await dropMine(scene.id);
  mine = mine.filter((x) => x.id !== scene.id);
  location.hash = '';
};
$('stop').onclick = () => run?.stop();
$('restart').onclick = () => { if (run) { run.again = true; run.stop(); } };
$('please').onclick = () => run?.please?.();
$('pause').onclick = async () => {
  if (!run) return;
  await run.pause(!run.paused);
  $('stage').classList.toggle('paused', !!run?.paused);
  $('pause').textContent = run?.paused ? 'Carry on' : 'Pause';
};
$('peek').onclick = () => { $('showlines').checked = !$('showlines').checked; peek(); };
// After a click the space bar goes back to calling for a line. With the keyboard, focus stays where it is.
for (const b of document.querySelectorAll('.dock button')) b.addEventListener('click', (e) => e.detail && b.blur());
addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || !run || $('stage').hidden || e.target.closest?.('button')) return;
  e.preventDefault();
  if (!e.repeat && !run.paused) run.please?.();
});
$('toscript').onclick = () => { if ($('new').hidden) $('back').click(); };
$('tostage').onclick = () => { $('take').pause(); begin(false); };
$('toreview').onclick = () => review(takes.findLastIndex((t) => t.scene === scene));
window.__karyashala = { takes, get run() { return run; } };
