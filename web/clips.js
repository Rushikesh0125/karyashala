// Finds the sound for each line: a file for the sample scenes, a freshly cast voice for uploaded ones.
import { hintOf } from './match.js';
import { getClip, putClip } from './mine.js';
import { stillHere } from './voices.js';

const waiting = new Map(), queue = [];
let busy = 0;

/** Runs a few requests at a time. Lines needed now go before ones fetched in advance. */
const inTurn = (job, soon) => new Promise((ok, no) => {
  queue[soon ? 'unshift' : 'push'](() => job().then(ok, no).finally(() => { busy--; next(); }));
  next();
});
const next = () => { while (busy < 4 && queue.length) { busy++; queue.shift()(); } };

export async function speak(body) {
  for (let go = 0; ; go++) {
    const res = await fetch('api/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (res?.ok) return res.arrayBuffer();
    if (go === 3 || (res && res.status !== 429 && res.status < 500)) throw new Error((await res?.json().catch(() => null))?.error ?? 'The cast could not be reached. Check your connection.');
    await new Promise((r) => setTimeout(r, (res?.status === 429 ? 6000 : 1200) * (go + 1)));
  }
}

export const request = (scene, line, text) => {
  const c = scene.cast[line.who];
  return { text, lang: scene.lang, speaker: stillHere(scene.lang, c.speaker), pace: c.pace, pitch: c.pitch ?? 0 };
};

/** Sound data for names like line_3, hint_3 or full_3. */
export async function clip(scene, name, soon = true) {
  if (!scene.mine) {
    const res = await fetch(`audio/${scene.id}/${name}.mp3`);
    if (!res.ok) throw new Error(`Missing clip ${name}`);
    return res.arrayBuffer();
  }
  const [kind, i] = name.split('_'), line = scene.lines[i], words = line.spoken ?? line.text;
  const body = request(scene, line, kind === 'hint' ? hintOf(words) : words);
  return kept(`${scene.id}|plain|${JSON.stringify(body)}`, body, soon); // a changed line or voice is recorded again
}

/** One word by itself, a little slower than in the scene. */
export const wordClip = (scene, line, word) => {
  const body = { ...request(scene, line, word), pace: 0.85 };
  return kept(`${scene.id}|word|${JSON.stringify(body)}`, body, true);
};

/** Asks for a sound once and keeps it in this browser. */
async function kept(key, body, soon) {
  if (!waiting.has(key)) {
    waiting.set(key, (async () => {
      const had = await getClip(key).catch(() => null);
      if (had) return had;
      const bytes = await inTurn(() => speak(body), soon);
      await putClip(key, bytes).catch(() => {});
      return bytes;
    })().finally(() => waiting.delete(key)));
  }
  return (await waiting.get(key)).slice(0);
}

/** Records the whole cast in the background while the actor reads the script. */
export const warm = (scene) => Promise.allSettled(scene.lines.flatMap((_, i) => [`line_${i}`, `hint_${i}`]).map((n) => clip(scene, n, false)));

// ---- What voices.py does with ffmpeg for the sample scenes, done here for new ones ----

/** Cuts silence off both ends, evens the volume and, for the wings, turns the voice into a whisper. */
export function treat(ctx, buffer, whispered) {
  let d = buffer.getChannelData(0);
  const quiet = 0.006, pad = Math.round(buffer.sampleRate * 0.03);
  let a = 0, b = d.length - 1;
  while (a < b && Math.abs(d[a]) < quiet) a++;
  while (b > a && Math.abs(d[b]) < quiet) b--;
  if (b - a < pad) return buffer;
  d = d.slice(Math.max(0, a - pad), Math.min(d.length, b + pad));
  if (whispered) d = whisper(d);
  let sum = 0, top = 0;
  for (const x of d) { sum += x * x; top = Math.max(top, Math.abs(x)); }
  const gain = Math.min(0.11 / Math.sqrt(sum / d.length || 1), 0.9 / (top || 1));
  const out = ctx.createBuffer(1, d.length, buffer.sampleRate), o = out.getChannelData(0);
  for (let i = 0; i < d.length; i++) o[i] = d[i] * gain;
  return out;
}

/** Keeps the shape of the mouth and replaces the vibration with noise, which is what a whisper is. */
export function whisper(d, N = 512) {
  const out = new Float32Array(d.length + N), hop = N / 4, re = new Float32Array(N), im = new Float32Array(N);
  const win = Float32Array.from({ length: N }, (_, i) => Math.sin(Math.PI * (i + 0.5) / N) ** 2);
  for (let s = 0; s < d.length; s += hop) {
    for (let i = 0; i < N; i++) { re[i] = (d[s + i] ?? 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= N / 2; k++) {
      const size = k < 6 ? 0 : Math.hypot(re[k], im[k]), turn = Math.random() * 2 * Math.PI; // the lowest bins are the hum of the voice
      re[k] = size * Math.cos(turn);
      im[k] = k === N / 2 ? 0 : size * Math.sin(turn);
      if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; }
    }
    for (let i = 0; i < N; i++) im[i] = -im[i];
    fft(re, im);
    for (let i = 0; i < N; i++) out[s + i] += re[i] / N * win[i];
  }
  return out.subarray(0, d.length);
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const step = -2 * Math.PI / len;
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(step * k), s = Math.sin(step * k);
      for (let i = k; i < n; i += len) {
        const m = i + len / 2, x = re[m] * c - im[m] * s, y = re[m] * s + im[m] * c;
        re[m] = re[i] - x; im[m] = im[i] - y; re[i] += x; im[i] += y;
      }
    }
  }
}
