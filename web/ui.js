// Small helpers shared by the pages.
export const $ = (id) => document.getElementById(id);
export const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export { FEELINGS } from './feelings.js';
/** The picture for a scene. Uploaded scenes share an empty stage. */
export const art = (s, wide = false) => `art/${s.mine ? 'stage' : s.id}${wide ? '-wide' : ''}.webp`;
export async function loadScene(id) {
  if (!/^[a-z]{1,20}$/.test(id)) return null;
  const res = await fetch(`scenes/${id}.json`);
  return res.ok ? res.json() : null;
}
export const loadScenes = async () => Promise.all((await (await fetch('scenes/index.json')).json()).map(loadScene));

/** Browser recordings don't store their length, and without it you can't jump around in them. */
// A recording without a picture shows only its controls, not a black box.
for (const type of ['loadedmetadata', 'resize']) globalThis.document?.addEventListener(type, ({ target: v }) => { if (v.tagName === 'VIDEO') v.classList.toggle('voice', !v.videoWidth); }, true);

export function loadTake(video, src) {
  video.onloadedmetadata = () => {
    if (Number.isFinite(video.duration)) return;
    video.ontimeupdate = () => { video.ontimeupdate = null; video.currentTime = 0; };
    video.currentTime = 1e7;
  };
  video.src = src;
}

/** Plays one line of a take and stops at its end. Resolves when it stops for any reason. */
export function playPart(video, { start, end }) {
  return new Promise((done) => {
    const stop = () => { video.removeEventListener('timeupdate', watch); video.removeEventListener('pause', stop); done(); };
    const watch = () => { if (video.currentTime >= end + 0.2) video.pause(); };
    video.pause();
    video.currentTime = Math.max(0, start - 0.2);
    video.play().then(() => { video.addEventListener('timeupdate', watch); video.addEventListener('pause', stop); }, done);
  });
}

export async function openDevices(wantCamera, audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: false }) {
  if (!navigator.mediaDevices) throw new Error('This browser can only use a microphone on a secure (https) page.');
  if (wantCamera) {
    try { return await navigator.mediaDevices.getUserMedia({ audio, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } }); }
    catch { /* no camera, or not allowed: sound alone still works */ }
  }
  try { return await navigator.mediaDevices.getUserMedia({ audio }); }
  catch (e) {
    throw new Error(e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in the address bar, then try again.' : 'No microphone was found.');
  }
}

export function recorderFor(stream) {
  const video = stream.getVideoTracks().length > 0;
  const mimeType = (video ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/mp4'])
    .find((t) => MediaRecorder.isTypeSupported(t));
  return new MediaRecorder(stream, { ...(mimeType && { mimeType }), videoBitsPerSecond: 1_500_000 });
}

/** Sends a form and returns the answer, or throws the server's own explanation. */
export async function send(url, fields) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  let res;
  try { res = await fetch(url, { method: 'POST', body: form }); } catch { throw new Error('No connection. Try again.'); }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? 'That did not work. Try again.');
  return out;
}

// Which takes this browser shared, with the private keys that open their replies.
export const shared = {
  all() { try { return JSON.parse(localStorage.getItem('shared-takes')) ?? []; } catch { return []; } },
  add(t) { localStorage.setItem('shared-takes', JSON.stringify([t, ...this.all().filter((x) => x.expires > Date.now())])); },
  drop(id) { localStorage.setItem('shared-takes', JSON.stringify(this.all().filter((x) => x.id !== id))); },
};
