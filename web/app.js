import { Rehearsal } from './rehearsal.js';
import { $, make, clock, loadScene, loadTake, openDevices, send, shared } from './ui.js';

const scene = await loadScene();
const people = Object.keys(scene.roles);
const takes = [];
let role = people[0], run = null, lastDemo = false;

const show = (id) => { for (const m of document.querySelectorAll('main')) m.hidden = m.id !== id; scrollTo(0, 0); };

$('title').textContent = scene.title;
$('premise').textContent = scene.setup;
for (const id of people) {
  const r = scene.roles[id];
  const input = make('input', { type: 'radio', name: 'role', value: id, checked: id === role });
  input.onchange = () => { role = id; drawScript(); };
  $('roles').append(make('label', { className: 'role' }, input, make('b', { textContent: `${r.name} (${r.nameEn})` }), make('span', { textContent: r.about })));
}
function drawScript() {
  $('script').replaceChildren(...scene.lines.map((l) => make('li', { className: l.who === role ? 'mine' : '' },
    make('b', { textContent: scene.roles[l.who].nameEn + (l.who === role ? ' (you)' : '') }),
    make('p', { lang: 'hi', textContent: l.text }), make('small', { textContent: `${l.roman} ${l.en}` }))));
}
drawScript();

async function begin(demo) {
  $('problem').textContent = '';
  $('start').disabled = $('demo').disabled = $('again').disabled = true;
  let stream = null;
  try {
    if (!demo) stream = await openDevices($('camera').checked);
    run = new Rehearsal({ scene, role, stream, demo, clipBase: `audio/${scene.id}` });
    await run.prepare();
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop());
    show('book');
    $('problem').textContent = e.message;
    return;
  } finally { $('start').disabled = $('demo').disabled = $('again').disabled = false; }

  lastDemo = demo;
  const filmed = !!stream?.getVideoTracks().length;
  $('stage').className = filmed ? 'camera' : '';
  $('mirror').hidden = !filmed;
  $('mirror').srcObject = filmed ? stream : null;
  if (filmed) $('mirror').play();
  people.forEach((id, n) => { const e = $(n ? 'nameB' : 'nameA'); e.textContent = scene.roles[id].name; e.className = id === role ? 'me' : ''; });
  $('tag').textContent = demo ? 'Demo: a recorded voice plays the actor' : '';
  $('turn').textContent = 'Quiet, please…';
  $('caption').textContent = $('captionEn').textContent = '';
  $('wings').className = '';
  show('stage');
  follow(run);
  const take = await run.run();
  $('mirror').srcObject = null;
  run = null;
  if (!take || !take.marks.some((m) => m.mine && m.how !== 'stopped')) return show('book');
  takes.push({ ...take, url: URL.createObjectURL(take.blob) });
  review(takes.length - 1);
}

function follow(r) {
  const spoken = (line, hit) => {
    const parts = line.text.split(/\s+/);
    $('caption').replaceChildren(...parts.flatMap((w, n) => [make('span', { textContent: w, className: hit[n] ? '' : 'no' }), ' ']));
  };
  const on = (type, fn) => r.addEventListener(type, (e) => fn(e.detail));
  on('line', ({ i, mine }) => {
    const line = scene.lines[i];
    $('stage').classList.toggle('mine', mine);
    people.forEach((id, n) => $(n ? 'nameB' : 'nameA').classList.toggle('on', id === line.who));
    $('turn').textContent = mine ? 'Your line' : scene.roles[line.who].nameEn;
    const visible = !mine || $('showlines').checked;
    $('caption').textContent = visible ? line.text : '';
    $('captionEn').textContent = visible ? line.en : '';
  });
  on('heard', ({ i, hit }) => spoken(scene.lines[i], hit));
  on('whisper', ({ i, kind }) => {
    const t = scene.lines[i].text;
    $('wings').textContent = kind === 'hint' ? `${t.split(/\s+/).slice(0, 2).join(' ')}…` : t;
    $('wings').className = 'on';
  });
  on('lineend', () => { $('wings').className = ''; });
  on('cover', ({ i }) => {
    const other = people.find((p) => p !== role);
    $('stage').classList.remove('mine');
    $('wings').className = '';
    people.forEach((id, n) => $(n ? 'nameB' : 'nameA').classList.toggle('on', id === other));
    $('turn').textContent = `${scene.roles[other].nameEn} covers for you`;
    $('caption').textContent = scene.lines[i].cover;
    $('captionEn').textContent = '';
  });
  on('trouble', () => { $('turn').textContent = "Can't check your words right now. Carry on."; });
  on('level', ({ level }) => { $('meter').firstElementChild.style.transform = `scaleX(${Math.min(1, level * 7)})`; });
}

const HOW = { said: 'You had it', whispered: 'After a whisper', covered: 'Missed, so the cast covered', stopped: 'Scene stopped here' };

function review(n) {
  const t = takes[n], mine = t.marks.filter((m) => m.mine);
  const clean = mine.filter((m) => m.how === 'said').length;
  $('takeinfo').textContent = `${t.demo ? 'Demo take' : `Take ${n + 1}`} as ${scene.roles[t.role].nameEn}: ${clean} of ${mine.length} lines without help${t.complete ? '' : ', stopped early'}`;
  const v = $('take');
  loadTake(v, t.url);
  $('results').replaceChildren(...mine.map((m) => {
    const b = make('button', { className: m.how }, make('span', { textContent: clock(m.start) }),
      make('span', { lang: 'hi', textContent: scene.lines[m.i].text }),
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
      ...Object.entries(scene.feelings).map(([k, name]) => make('option', { value: k, textContent: name })));
    pick.dataset.line = m.i;
    pick.value = picked.has(m.i) ? line.feel : '';
    return make('label', {}, make('span', { lang: 'hi', textContent: line.text }), pick);
  }));
  $('shareform').onsubmit = async (e) => {
    e.preventDefault();
    const aims = Object.fromEntries([...$('aims').querySelectorAll('select')].filter((s) => s.value).map((s) => [s.dataset.line, s.value]));
    if (!Object.keys(aims).length) { $('shareproblem').textContent = 'Choose a feeling for at least one line.'; return; }
    const info = { scene: scene.id, role: t.role, name: $('actor').value, question: $('ask').value, aims, marks: able.map(({ i, start, end }) => ({ i, start, end })) };
    $('sharebutton').disabled = true;
    $('sharebutton').textContent = 'Uploading…';
    try {
      const { id, key, expires } = await send('api/takes', { info: JSON.stringify(info), take: t.blob });
      shared.add({ id, key, expires, role: t.role, at: Date.now() });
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
  $('shared').hidden = !list.length;
  $('sharedlist').replaceChildren(...list.map((t) => make('li', {}, make('a', { href: `feedback.html#${t.id}`,
    textContent: `${scene.roles[t.role]?.nameEn ?? 'Take'}, shared ${new Date(t.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` }))));
}
drawShared();

$('start').onclick = () => begin(false);
$('demo').onclick = () => begin(true);
$('again').onclick = () => { $('take').pause(); begin(lastDemo); };
$('back').onclick = () => { $('take').pause(); show('book'); };
$('stop').onclick = () => run?.stop();
window.__prompter = { takes, get run() { return run; } };
