// Tap a word in the script to hear it, in the voice of the character who says it.
import { wordClip } from './clips.js';
import { split } from './say.js';

const player = new Audio();
let latest = 0, lit = null;
const light = (el, how) => { lit?.classList.remove('getting', 'playing'); lit = how ? el : null; if (how) el.classList.add(how); };
const tell = (text) => {
  let box = document.getElementById('heard');
  if (!box) { box = document.createElement('p'); box.id = 'heard'; box.role = 'status'; document.body.append(box); }
  box.textContent = text;
};
player.onended = () => light();

/** Stops any word being played, such as when the scene starts. */
export function hush() { latest++; player.pause(); light(); tell(''); }

/** Only the word: no commas, quotes or full stops, which a voice can stumble on. */
export const bare = (word) => word.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');

async function play(scene, line, word, el) {
  hush();
  const mine = latest;
  for (const v of document.querySelectorAll('video')) v.pause();
  light(el, 'getting');
  try {
    const bytes = await wordClip(scene, line, word);
    if (mine !== latest) return; // another word was tapped meanwhile
    if (player.src) URL.revokeObjectURL(player.src);
    player.src = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    light(el, 'playing');
    await player.play();
  } catch (e) {
    if (mine !== latest || e.name === 'AbortError') return;
    light();
    tell(e.message || 'That word could not be played. Try again.');
  }
}

/** Turns the words of a line, made by dialogue(), into buttons. Tab goes from line to line, arrows from word to word. */
export function playable(nodes, scene, line) {
  const written = split(line.text), spoken = line.spoken ? split(line.spoken) : [];
  // Hindi typed in English letters is said from its own script, when the two line up.
  const said = written.map((w, i) => bare(spoken.length === written.length ? spoken[i] : w));
  const row = [];
  let i = 0;
  const out = nodes.map((n) => {
    if (!(n instanceof Element)) return n;
    const word = said[i++];
    if (!word) return n;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = n.className;
    b.tabIndex = row.length ? -1 : 0;
    b.append(...n.childNodes);
    b.onclick = () => play(scene, line, word, b);
    row.push(b);
    return b;
  });
  const move = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], to = row[row.indexOf(e.currentTarget) + step];
    if (!step || !to) return;
    e.preventDefault();
    e.currentTarget.tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
  };
  for (const b of row) b.onkeydown = move;
  return out;
}
