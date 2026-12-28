// Shared takes and the replies to them. These are videos of people, so:
// links can't be guessed, only the actor can read replies or delete, and everything goes after 7 days.

import { LANGS, VOICES } from '../web/voices.js';

const DAY = 86_400_000;
export const KEEP = 7 * DAY;
const MAX_TAKE = 24_000_000, MAX_DEMO = 15_000_000, MAX_REPLIES = 30;
const MEDIA = ['video/webm', 'video/mp4', 'audio/webm', 'audio/mp4'];
const ID = /^[A-Za-z0-9_-]{22}$/;

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const no = (status, error) => json({ error }, status);
const secret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const digest = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const encode = (o) => new TextEncoder().encode(JSON.stringify(o));
const decode = (b) => JSON.parse(new TextDecoder().decode(b));
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const word = (v) => (typeof v === 'string' && /^[a-z]{1,20}$/.test(v) ? v : null);
const lineNo = (v) => (Number.isInteger(v) && v >= 0 && v < 200 ? v : null);
const kindOf = (type) => MEDIA.find((m) => m === String(type ?? '').split(';')[0]);

/** Reads the details of a take or reply, or returns the refusal to send back. */
async function readInfo(request) {
  const length = Number(request.headers.get('content-length'));
  if (!length) return no(411, 'Size missing');
  if (length > 400_000) return no(413, 'That is too long');
  const given = await request.json().catch(() => null);
  return given && typeof given === 'object' ? given : no(400, 'Details missing');
}

/** Recordings are sent by themselves and go straight to storage, so the server never has to unpack them. */
async function keep(request, env, id, key, max, meta) {
  const bytes = Number(request.headers.get('content-length')), type = kindOf(request.headers.get('content-type'));
  if (!type) return no(415, 'That is not a recording');
  if (!bytes) return no(411, 'Size missing');
  if (bytes > max) return no(413, 'That recording is too large');
  const refusal = await env.room?.(id, bytes, meta.expires);
  if (refusal) return no(403, refusal);
  await env.STORE.put(key, request.body, meta.expires);
  return null;
}

async function play(store, key, type, request) {
  const whole = store.stream && !request.headers.has('range');
  const found = whole ? await store.stream(key) : await store.get(key);
  return found ? media(found, type, request) : no(404, 'Not found');
}

/** `bytes` can be a stream when the whole recording is wanted. */
function media(bytes, type, request) {
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!m || (!m[1] && !m[2])) return new Response(bytes, { headers });
  const size = bytes.length;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(bytes.subarray(from, to + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${to}/${size}` } });
}

/** `env.STORE` has put(key, bytes or stream, until), get(key), list(prefix) and remove(prefix). `path` is what follows /api/takes. */
export async function takes(request, env, path, now = Date.now()) {
  const store = env.STORE;
  const [id, part, item, ...rest] = path.split('/').filter(Boolean);
  if (rest.length) return no(404, 'Not found');
  if (!id) return request.method === 'POST' ? create(request, store, now) : no(405, 'Use POST');
  if (!ID.test(id)) return no(404, 'Not found');

  const raw = await store.get(`${id}/meta`);
  const meta = raw && decode(raw);
  if (!meta || meta.expires < now) {
    if (meta) await store.remove(`${id}/`);
    return no(404, 'This take is gone. Shared takes are deleted after 7 days.');
  }
  const isOwner = async () => meta.owner === await digest(request.headers.get('x-owner-key') ?? '');
  const { method } = request;

  if (!part && method === 'GET') {
    // The feelings the actor aimed for stay out of this, so nobody is given the answer before guessing.
    const { owner, aims, ...open } = meta;
    return json(await isOwner() ? { ...open, aims } : { ...open, ask: Object.keys(aims).map(Number) });
  }
  if (!part && method === 'DELETE') {
    if (!await isOwner()) return no(403, 'Only the actor can delete this');
    await store.remove(`${id}/`);
    return json({ ok: true });
  }
  if (part === 'video' && !item && method === 'PUT') {
    if (!await isOwner()) return no(403, 'Only the actor can do that');
    return await keep(request, env, id, `${id}/take`, MAX_TAKE, meta) ?? json({ ok: true }, 201);
  }
  if (part === 'video' && !item && method === 'GET') {
    return play(store, `${id}/take`, meta.type, request);
  }
  // A coach's recording comes first and gets a name. The reply that follows mentions it.
  if (part === 'demos' && !item && method === 'POST') {
    const demo = secret();
    return await keep(request, env, id, `${id}/demo-${demo}`, MAX_DEMO, meta) ?? json({ demo }, 201);
  }
  if (part === 'replies' && !item && method === 'POST') return reply(request, store, id, meta, now);
  if (part === 'replies' && method === 'GET') {
    if (!await isOwner()) return no(403, 'Only the actor can read replies');
    if (!item) {
      const keys = (await store.list(`${id}/reply-`)).sort();
      const all = await Promise.all(keys.map(async (k) => decode(await store.get(k))));
      return json(all.sort((a, b) => a.at - b.at));
    }
    if (!ID.test(item)) return no(404, 'Not found');
    const info = await store.get(`${id}/reply-${item}`), about = info && decode(info).demo;
    return about ? play(store, `${id}/demo-${about.id}`, about.type, request) : no(404, 'Not found');
  }
  return no(404, 'Not found');
}

async function create(request, store, now) {
  const given = await readInfo(request);
  if (given instanceof Response) return given;
  const type = kindOf(given.type);
  if (!type) return no(415, 'That is not a recording');
  const marks = (Array.isArray(given.marks) ? given.marks : []).slice(0, 200)
    .map((m) => ({ i: lineNo(m?.i), start: Number(m?.start), end: Number(m?.end) }))
    .filter((m) => m.i !== null && Number.isFinite(m.start) && Number.isFinite(m.end));
  const aims = {};
  for (const [i, feel] of Object.entries(given.aims ?? {}).slice(0, 10)) {
    if (word(feel) && marks.some((m) => m.i === Number(i))) aims[Number(i)] = feel;
  }
  if (!word(given.scene) || !word(given.role) || !marks.length || !Object.keys(aims).length) return no(400, 'Details missing');

  // A sample scene is on every device. The actor's own scene has to travel with the take.
  const script = given.script ? cleanScript(given.script) : null;
  if (given.script && (!script || script.id !== given.scene || !script.roles[given.role] || marks.some((m) => !script.lines[m.i]))) return no(400, 'That script could not be read');

  const id = secret(), key = secret();
  const meta = { ...(script && { script }), scene: given.scene, role: given.role, name: text(given.name, 40), question: text(given.question, 300), marks, aims, type, at: now, expires: now + KEEP, owner: await digest(key) };
  await store.put(`${id}/meta`, encode(meta), meta.expires);
  return json({ id, key, expires: meta.expires }, 201);
}

/** Keeps only what a friend or coach needs, in the shape and size expected. */
function cleanScript(s) {
  if (!word(s.id) || !Object.hasOwn(LANGS, s.lang) || !Array.isArray(s.lines) || !s.lines.length || s.lines.length > 200) return null;
  const ids = Object.keys(s.roles ?? {}).filter(word).slice(0, 30);
  const roles = Object.fromEntries(ids.map((id) => [id, { name: text(s.roles[id]?.name, 60), nameEn: text(s.roles[id]?.nameEn, 60) }]));
  const cast = Object.fromEntries(ids.map((id) => {
    const c = s.cast?.[id] ?? {}, voices = VOICES[s.lang].flat();
    return [id, { speaker: voices.includes(c.speaker) ? c.speaker : voices[0], pace: Number(c.pace) || 1, pitch: Number(c.pitch) || 0 }];
  }));
  const lines = s.lines.map((l) => ({ who: l?.who, text: text(l?.text, 700), en: text(l?.en, 1000), feel: word(l?.feel) ?? 'calm', ...(l?.spoken && { spoken: text(l.spoken, 700) }), ...(l?.roman && { roman: text(l.roman, 2000) }) }));
  if (lines.some((l) => !ids.includes(l.who) || !l.text)) return null;
  return { id: s.id, mine: true, lang: s.lang, language: LANGS[s.lang][0], title: text(s.title, 120), titleEn: text(s.titleEn, 120), roles, cast, lines };
}

async function reply(request, store, id, meta, now) {
  if ((await store.list(`${id}/reply-`)).length >= MAX_REPLIES) return no(429, 'This take already has 30 replies');
  const given = await readInfo(request);
  if (given instanceof Response) return given;
  const guesses = {};
  for (const i of Object.keys(meta.aims)) if (word(given.guesses?.[i])) guesses[i] = given.guesses[i];
  const line = lineNo(given.demoLine), type = kindOf(given.demoType);
  const hasDemo = given.demo !== undefined;
  if (hasDemo && (!ID.test(given.demo) || !type || !meta.marks.some((m) => m.i === line))) return no(415, 'That is not a recording of one of these lines');
  const out = { id: secret(), at: now, name: text(given.name, 40) || 'Someone', coach: given.coach === true, guesses, note: text(given.note, 1000), demo: hasDemo ? { id: given.demo, line, type } : null };
  if (!Object.keys(guesses).length && !out.note && !hasDemo) return no(400, 'Add a guess, a note or a recording first');
  await store.put(`${id}/reply-${out.id}`, encode(out), meta.expires);
  return json({ ok: true, aims: meta.aims }, 201); // now they may see what the actor was going for
}

/** Deletes everything past its date, including takes nobody opens again. */
export async function sweep(store, now = Date.now()) {
  for (const key of await store.list('')) {
    if (!key.endsWith('/meta')) continue;
    const raw = await store.get(key);
    if (raw && decode(raw).expires < now) await store.remove(key.slice(0, -4));
  }
}
