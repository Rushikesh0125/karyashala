// The actor's private page: what people saw, what they said, and how they would play it.
import { dialogue } from './say.js';
import { $, make, art, FEELINGS, loadScene, loadTake, fetchTake, playPart, shared } from './ui.js';

const id = location.hash.slice(1), api = `api/takes/${id}`;
const mine = shared.all().find((t) => t.id === id);
const headers = { 'x-owner-key': mine?.key ?? '' };
const show = (which) => { for (const m of document.querySelectorAll('main')) m.hidden = m.id !== which; };
const nameOf = (r) => r.name + (r.coach ? ' (coach)' : '');
const demos = new Map();
let seen = '', timer;
addEventListener('hashchange', () => location.reload());

const res = mine ? await fetch(api, { headers }).catch(() => null) : null;
const take = res?.ok ? await res.json() : null;
const scene = take && (take.script ?? await loadScene(take.scene));
if (!scene || !take.aims) {
  $('why').textContent = !mine ? 'Only the browser that shared this take can open its feedback.'
    : res?.status === 404 ? 'This take is gone. Shared takes are deleted after 7 days.' : 'Your feedback could not be opened. Try again in a moment.';
  if (mine && res?.status === 404) shared.drop(id);
  show('gone');
} else {
  $('who').textContent = `${scene.titleEn} · Your take as ${scene.roles[take.role].nameEn}`;
  $('heading').textContent = 'What people saw';
  $('retake').href = `./#${scene.id}`;
  $('expires').textContent = `Deleted automatically on ${new Date(take.expires).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}, with every reply.`;
  $('take').poster = art(scene, true);
  fetchTake($('take'), `${api}/video`);
  show('feedback');
  await refresh();
  timer = setInterval(() => document.hidden || refresh(), 15000);
}

async function refresh() {
  const r = await fetch(`${api}/replies`, { headers }).catch(() => null);
  if (!r?.ok) return;
  const replies = await r.json(), now = JSON.stringify(replies);
  if (now === seen) return;
  seen = now;
  draw(replies);
}

function draw(replies) {
  $('empty').hidden = replies.length > 0;
  const lines = [...new Set([...Object.keys(take.aims).map(Number), ...replies.flatMap((r) => (r.demo ? [r.demo.line] : []))])].sort((a, b) => a - b);
  $('lines').replaceChildren(...lines.map((i) => {
    const mark = take.marks.find((m) => m.i === i), aim = take.aims[i];
    const li = make('li', { className: 'verdict' }, make('p', { lang: scene.lang }, ...dialogue(scene, scene.lines[i].text, scene.lines[i].roman)));
    const guesses = replies.filter((r) => r.guesses[i]);
    if (aim) {
      const got = guesses.filter((r) => r.guesses[i] === aim).length;
      li.append(make('p', { className: 'aim', textContent: `You were going for ${FEELINGS[aim].toLowerCase()}.${guesses.length ? ` ${got} of ${guesses.length} saw it.` : ''}` }));
      const by = Object.groupBy ? Object.groupBy(guesses, (r) => r.guesses[i]) : guesses.reduce((o, r) => ((o[r.guesses[i]] ??= []).push(r), o), {});
      li.append(make('ul', { className: 'plain tally' }, ...Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([feel, who]) =>
        make('li', { className: feel === aim ? 'hit' : '' }, make('b', { textContent: FEELINGS[feel] ?? feel }), ` ${who.map(nameOf).join(', ')}`))));
    }
    const you = make('button', { textContent: 'Play your version' });
    you.onclick = () => playPart($('take'), mark);
    li.append(you);
    for (const r of replies.filter((x) => x.demo?.line === i)) li.append(demoCard(r, mark));
    return li;
  }));
  const notes = replies.filter((r) => r.note);
  $('noteshead').hidden = !notes.length;
  $('notes').replaceChildren(...notes.map((r) => make('li', {}, make('b', { textContent: nameOf(r) }), make('p', { textContent: r.note }))));
}

/** Someone showing how they would play the line. Kept between refreshes so it doesn't stop mid-play. */
function demoCard(r, mark) {
  if (demos.has(r.id)) return demos.get(r.id);
  const v = make('video', { controls: true, playsInline: true });
  const both = make('button', { textContent: 'Play yours, then theirs', disabled: true });
  const card = make('div', { className: 'democard' }, make('p', { textContent: `${nameOf(r)} shows you how` }), v, both);
  both.onclick = async () => { v.pause(); await playPart($('take'), mark); v.currentTime = 0; v.play(); };
  fetch(`${api}/replies/${r.id}`, { headers }).then(async (x) => {
    if (!x.ok) throw new Error();
    loadTake(v, URL.createObjectURL(await x.blob()));
    both.disabled = false;
  }).catch(() => { demos.delete(r.id); card.append(make('p', { textContent: 'This recording could not be loaded. Reload the page to try again.' })); });
  demos.set(r.id, card);
  return card;
}

$('copy').onclick = async () => {
  const link = new URL(`watch.html#${id}`, location.href).href;
  try { await navigator.clipboard.writeText(link); $('copy').textContent = 'Copied'; } catch { prompt('Copy this link', link); }
};
$('delete').onclick = async () => {
  if (!confirm('Delete this take and every reply? This cannot be undone.')) return;
  const r = await fetch(api, { method: 'DELETE', headers }).catch(() => null);
  if (!r?.ok) { $('problem').textContent = 'It could not be deleted. Try again.'; return; }
  clearInterval(timer);
  shared.drop(id);
  location.href = './';
};
