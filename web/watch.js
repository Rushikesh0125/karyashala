// For the friend or coach who opens a shared link.
import { dialogue } from './say.js';
import { speak, request } from './clips.js';
import { $, make, art, clock, FEELINGS, loadScene, loadTake, fetchTake, playPart, openDevices, recorderFor, sendJson, sendMedia, MOST_DEMO } from './ui.js';

const id = location.hash.slice(1), api = `api/takes/${id}`;
const LONGEST = 30; // seconds for one demonstrated line
const show = (which) => { for (const m of document.querySelectorAll('main')) m.hidden = m.id !== which; scrollTo(0, 0); };
let demo = null, busy = null;
addEventListener('hashchange', () => location.reload());

const res = await fetch(api).catch(() => null);
const take = res?.ok ? await res.json() : null;
const scene = take && (take.script ?? await loadScene(take.scene));
if (!scene) {
  $('why').textContent = res && res.status !== 404 ? 'This take could not be opened. Try again in a moment.' : 'This take is gone. Shared takes are deleted after 7 days, or sooner if the actor removes them.';
  show('gone');
} else open();

function open() {
  const actor = take.name || 'The actor', role = scene.roles[take.role];
  $('who').textContent = `${scene.titleEn} · ${scene.language}`;
  $('act').href = scene.mine ? './' : `./#${scene.id}`;
  if (scene.mine) $('act').textContent = 'Rehearse a scene of your own';
  $('heading').textContent = `${actor} as ${role.nameEn}`;
  $('question').textContent = take.question || 'Watch it once all the way through, then answer below.';
  $('take').poster = art(scene, true);
  fetchTake($('take'), `${api}/video`);

  for (const i of take.ask) {
    const mark = take.marks.find((m) => m.i === i), line = scene.lines[i];
    const play = make('button', { type: 'button', textContent: `Play at ${clock(mark.start)}` });
    play.onclick = () => playPart($('take'), mark);
    const set = make('fieldset', { className: 'guess' }, make('legend', { lang: scene.lang }, ...dialogue(scene, line.text, line.roman)), make('p', { className: 'fine', textContent: line.en }), play);
    const chips = make('div', { className: 'chips' });
    for (const [key, label] of Object.entries(FEELINGS)) {
      chips.append(make('label', {}, make('input', { type: 'radio', name: `g${i}`, value: key }), make('span', { textContent: label })));
    }
    set.append(chips);
    $('guesses').append(set);
  }
  for (const m of take.marks) $('line').append(make('option', { value: m.i, textContent: scene.lines[m.i].text }));
  $('line').value = take.ask[0];
  show('watch');
}

const say = (t, line) => { $('demostate').replaceChildren(t, ...(line ? dialogue(scene, line.text, line.roman) : [])); };
function clearDemo() {
  demo = null;
  $('demo').hidden = $('discard').hidden = true;
  $('demo').removeAttribute('src');
  $('record').textContent = 'Record this line';
  say('');
}
$('discard').onclick = clearDemo;
$('line').onchange = clearDemo; // a recording belongs to one line

$('record').onclick = async () => {
  if (busy) return busy.stop();
  clearDemo();
  $('take').pause();
  const i = Number($('line').value), v = $('demo');
  $('record').disabled = $('line').disabled = true;
  let stream;
  try {
    stream = await openDevices($('camera').checked);
    if (stream.getVideoTracks().length) { v.srcObject = stream; v.muted = true; v.controls = false; v.hidden = false; v.className = 'mirror'; v.play(); }
    // The line before it, so the coach answers someone instead of speaking into thin air.
    const before = scene.lines[i - 1];
    if (before && before.who !== take.role) {
      say(`${scene.roles[before.who].nameEn}: `, before);
      const cue = new Audio(scene.mine ? URL.createObjectURL(new Blob([await speak(request(scene, before, before.spoken ?? before.text))], { type: 'audio/mpeg' })) : `audio/${scene.id}/line_${i - 1}.mp3`);
      await new Promise((r) => { cue.onended = cue.onerror = r; cue.play().catch(r); });
    }
    const rec = recorderFor(stream), parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const ended = new Promise((r) => { rec.onstop = r; });
    rec.start();
    busy = rec;
    $('record').disabled = false;
    $('send').disabled = true;
    $('record').textContent = 'Stop recording';
    say('Go: ', scene.lines[i]);
    const limit = setTimeout(() => rec.state !== 'inactive' && rec.stop(), LONGEST * 1000);
    await ended;
    clearTimeout(limit);
    demo = { line: i, blob: new Blob(parts, { type: rec.mimeType }) };
    v.srcObject = null;
    v.className = '';
    v.muted = false;
    v.controls = true;
    v.hidden = $('discard').hidden = false;
    loadTake(v, URL.createObjectURL(demo.blob));
    $('record').textContent = 'Record it again';
    say('Watch it back. It is sent only when you press Send.');
  } catch (e) {
    v.srcObject = null;
    v.hidden = true;
    say(e.message);
  } finally {
    stream?.getTracks().forEach((t) => t.stop());
    busy = null;
    $('record').disabled = $('send').disabled = $('line').disabled = false;
  }
};

$('form').onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const guesses = {};
  for (const i of take.ask) { const on = document.querySelector(`[name=g${i}]:checked`); if (on) guesses[i] = on.value; }
  const info = { name: $('name').value, coach: $('coach').checked, note: $('note').value, guesses, demoLine: demo?.line };
  $('problem').textContent = '';
  $('send').disabled = $('record').disabled = true;
  try {
    // Kept once sent, so trying again doesn't upload it twice.
    if (demo) demo.sent ??= (await sendMedia(`${api}/demos`, demo.blob, { most: MOST_DEMO })).demo;
    const { aims } = await sendJson(`${api}/replies`, { ...info, ...(demo && { demo: demo.sent, demoType: demo.blob.type }) });
    $('take').pause();
    const actor = take.name || 'the actor';
    $('thanks').textContent = `Sent to ${actor}.`;
    $('reveal').replaceChildren(...Object.entries(aims).map(([i, aim]) => make('li', {},
      make('p', { lang: scene.lang }, ...dialogue(scene, scene.lines[i].text, scene.lines[i].roman)),
      make('p', { textContent: `They were going for ${FEELINGS[aim].toLowerCase()}. ${!guesses[i] ? "You didn't guess." : guesses[i] === aim ? 'You saw it too.' : `You saw ${FEELINGS[guesses[i]].toLowerCase()}.`}` }))));
    show('sent');
  } catch (err) { $('problem').textContent = err.message; }
  $('send').disabled = $('record').disabled = false;
};
