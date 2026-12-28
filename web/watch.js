// For the friend or coach who opens a shared link.
import { $, make, clock, loadScene, loadTake, playPart, openDevices, recorderFor, send } from './ui.js';

const id = location.hash.slice(1), api = `api/takes/${id}`;
const LONGEST = 30; // seconds for one demonstrated line
const show = (which) => { for (const m of document.querySelectorAll('main')) m.hidden = m.id !== which; scrollTo(0, 0); };
let demo = null, busy = null;
addEventListener('hashchange', () => location.reload());

const [scene, res] = await Promise.all([loadScene(), fetch(api).catch(() => null)]);
const take = res?.ok ? await res.json() : null;
if (!take || take.scene !== scene.id) {
  $('why').textContent = res && res.status !== 404 ? 'This take could not be opened. Try again in a moment.' : 'This take is gone. Shared takes are deleted after 7 days, or sooner if the actor removes them.';
  show('gone');
} else open();

function open() {
  const actor = take.name || 'The actor', role = scene.roles[take.role];
  $('who').textContent = `${actor} as ${role.nameEn} in ${scene.titleEn}`;
  $('question').textContent = take.question || 'Watch it once all the way through, then answer below.';
  loadTake($('take'), `${api}/video`);

  for (const i of take.ask) {
    const mark = take.marks.find((m) => m.i === i), line = scene.lines[i];
    const play = make('button', { type: 'button', textContent: `Play at ${clock(mark.start)}` });
    play.onclick = () => playPart($('take'), mark);
    const set = make('fieldset', { className: 'guess' }, make('legend', { lang: 'hi', textContent: line.text }), make('p', { className: 'fine', textContent: line.en }), play);
    const chips = make('div', { className: 'chips' });
    for (const [key, label] of Object.entries(scene.feelings)) {
      chips.append(make('label', {}, make('input', { type: 'radio', name: `g${i}`, value: key }), make('span', { textContent: label })));
    }
    set.append(chips);
    $('guesses').append(set);
  }
  for (const m of take.marks) $('line').append(make('option', { value: m.i, textContent: scene.lines[m.i].text }));
  $('line').value = take.ask[0];
  show('watch');
}

const say = (t) => { $('demostate').textContent = t; };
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
      say(`${scene.roles[before.who].nameEn}: ${before.text}`);
      const cue = new Audio(`audio/${scene.id}/line_${i - 1}.mp3`);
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
    say(`Go: ${scene.lines[i].text}`);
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
    const { aims } = await send(`${api}/replies`, { info: JSON.stringify(info), ...(demo && { demo: demo.blob }) });
    $('take').pause();
    const actor = take.name || 'the actor';
    $('thanks').textContent = `Sent to ${actor}.`;
    $('reveal').replaceChildren(...Object.entries(aims).map(([i, aim]) => make('li', {},
      make('p', { lang: 'hi', textContent: scene.lines[i].text }),
      make('p', { textContent: `They were going for ${scene.feelings[aim].toLowerCase()}. ${!guesses[i] ? "You didn't guess." : guesses[i] === aim ? 'You saw it too.' : `You saw ${scene.feelings[guesses[i]].toLowerCase()}.`}` }))));
    show('sent');
  } catch (err) { $('problem').textContent = err.message; }
  $('send').disabled = $('record').disabled = false;
};
