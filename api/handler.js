// The only code that sees the Sarvam key. Uses web-standard Request and Response,
// so the same file runs under Node here and on an edge host later.
import { takes } from './takes.js';
import { scripts, plainWav } from './scripts.js';
import { LANGS } from '../web/voices.js';

const MAX_BYTES = 1_000_000; // 30 seconds of 16 kHz mono sound, Sarvam's limit for one request
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function handle(request, env) {
  const url = new URL(request.url);
  // Other websites must not be able to spend this key from a visitor's browser.
  const origin = request.headers.get('origin');
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== url.host)) return json({ error: 'Wrong site' }, 403);
  if (/^\/api\/takes(\/|$)/.test(url.pathname)) return takes(request, env, url.pathname.slice('/api/takes'.length));
  if (/^\/api\/(read|outline|understand|say|voice)(\/|$)/.test(url.pathname)) return scripts(request, env, url.pathname.slice('/api'.length));
  if (url.pathname !== '/api/hear') return json({ error: 'Not found' }, 404);
  if (request.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const lang = url.searchParams.get('lang');
  if (!Object.hasOwn(LANGS, lang)) return json({ error: 'Unknown language' }, 400);
  if (!env.SARVAM_API_KEY) return json({ error: 'The server has no Sarvam key' }, 500);

  if (Number(request.headers.get('content-length')) > MAX_BYTES) return json({ error: 'Too long' }, 413);
  const sound = await request.arrayBuffer();
  if (sound.byteLength > MAX_BYTES) return json({ error: 'Too long' }, 413);
  if (!plainWav(sound)) return json({ error: 'Send a WAV file' }, 415);
  const refusal = await env.spend?.(Math.ceil(sound.byteLength / 32_000 * 0.82)); // 49 paise a minute
  if (refusal) return json({ error: refusal }, 403);

  const form = new FormData();
  form.set('model', 'saaras:v4');
  form.set('mode', 'verbatim');
  form.set('language_code', lang);
  form.set('file', new Blob([sound], { type: 'audio/wav' }), 'line.wav');
  try {
    const res = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST', body: form, signal: AbortSignal.timeout(10_000),
      headers: { 'api-subscription-key': env.SARVAM_API_KEY, 'user-agent': 'karyashala/1.0' },
    });
    if (!res.ok) {
      console.error('Sarvam returned', res.status);
      return json({ error: 'Could not check the line' }, 502);
    }
    return json({ text: (await res.json()).transcript ?? '' });
  } catch (e) {
    console.error('Sarvam request failed:', e.name);
    return json({ error: 'Could not check the line' }, 502);
  }
}
