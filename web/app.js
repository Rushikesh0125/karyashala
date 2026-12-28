import { hintOf } from './match.js';
import { Rehearsal } from './rehearsal.js';
import { warm } from './clips.js';
import { allMine, dropMine, saveMine } from './mine.js';
import { openNew } from './new.js';
import { addSounds, dialogue } from './say.js';
import { hush, playable } from './hear.js';
import { LANGS } from './voices.js';
import { $, make, art, clock, FEELINGS, loadScenes, loadTake, openDevices, send, shared } from './ui.js';

const samples = await loadScenes();
let mine = await allMine();
const takes = [];
let scene = samples[0], people = [], role = null, run = null, lastDemo = false, onlyLang = null;

const show = (id) => {
  for (const m of document.querySelectorAll('main')) m.hidden = m.id !== id;
  $('nav').hidden = id === 'stage';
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
function drawHome() {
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
function drawScript() {
  $('script').replaceChildren(...scene.lines.map((l) => {
    const words = make('p');
    words.append(...playable(dialogue(scene, l.text, l.roman), scene, l));
    words.lang = scene.lang;
    return make('li', { className: l.who === role ? 'mine' : '' }, make('b', { textContent: scene.roles[l.who].nameEn + (l.who === role ? ' (you)' : '') }), words,
      ...[l.en, [FEELINGS[l.feel], l.note].filter(Boolean).join('. ')].filter((x, n) => x && (!n || scene.mine)).map((x) => make('small', { textContent: x })));
  }));
}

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
  $('stage').className = filmed ? 'camera' : '';
  $('backdrop').src = art(scene, true);
  $('caption').lang = $('wings').lang = scene.lang.slice(0, 2);
  $('beats').replaceChildren(...scene.lines.map((l) => make('li', { className: l.who === role ? 'me' : '' })));
  $('mirror').hidden = !filmed;
  $('mirror').srcObject = filmed ? stream : null;
  if (filmed) $('mirror').play();
  $('names').className = `names${people.length > 2 ? ' many' : ''}`;
  $('names').replaceChildren(...people.map((id) => { const e = make('span', { className: id === role ? 'me' : '' }); say(e, scene.roles[id].name); return e; }));
  $('tag').textContent = demo ? 'Demo: a recorded voice plays the actor' : '';
  $('turn').textContent = 'Quiet on set…';
  $('caption').textContent = $('captionEn').textContent = '';
  $('wings').className = '';
  show('stage');
  follow(run);
  const take = await run.run();
  $('mirror').srcObject = null;
  run = null;
  if (!take || !take.marks.some((m) => m.mine && m.how !== 'stopped')) { choose(scene); return show('scene'); }
  takes.push({ ...take, scene, url: URL.createObjectURL(take.blob) });
  review(takes.length - 1);
}

function follow(r) {
  const caption = (text, roman, options) => $('caption').replaceChildren(...dialogue(scene, text, roman, options));
  const light = (who) => people.forEach((id, n) => $('names').children[n].classList.toggle('on', id === who));
  const on = (type, fn) => r.addEventListener(type, (e) => fn(e.detail));
  on('line', ({ i, mine }) => {
    const line = scene.lines[i];
    $('stage').classList.toggle('mine', mine);
    light(line.who);
    $('turn').textContent = mine ? 'Your line' : scene.roles[line.who].nameEn;
    const visible = !mine || $('showlines').checked;
    if (visible) caption(line.text, line.roman); else $('caption').textContent = '';
    $('captionEn').textContent = visible ? line.en : '';
  });
  on('heard', ({ i, hit }) => { if (hit.length === scene.lines[i].text.split(/\s+/).length) caption(scene.lines[i].text, scene.lines[i].roman, { hit }); });
  on('whisper', ({ i, kind }) => {
    const { text, roman } = scene.lines[i];
    $('wings').replaceChildren(...dialogue(scene, text, roman, { first: kind === 'hint' ? hintOf(text).split(/\s+/).length : undefined }), ...(kind === 'hint' ? ['…'] : []));
    $('wings').className = 'on';
  });
  on('lineend', ({ i, how }) => { $('wings').className = ''; $('beats').children[i].classList.add('past', how ?? 'said'); });
  on('cover', ({ i }) => {
    $('stage').classList.remove('mine');
    $('wings').className = '';
    if (!scene.lines[i].cover) { light(null); $('turn').textContent = 'The scene moves on'; return; }
    const other = people.find((p) => p !== role);
    light(other);
    $('turn').textContent = `${scene.roles[other].nameEn} covers for you`;
    caption(scene.lines[i].cover, scene.lines[i].coverRoman);
    $('captionEn').textContent = '';
  });
  on('trouble', () => { $('turn').textContent = "Can't check your words right now. Carry on."; });
  on('level', ({ level }) => { $('meter').firstElementChild.style.transform = `scaleX(${Math.min(1, level * 7)})`; });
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
      const { id, key, expires } = await send('api/takes', { info: JSON.stringify(info), take: t.blob });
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
window.__karyashala = { takes, get run() { return run; } };
