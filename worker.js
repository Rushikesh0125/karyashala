// Runs the app on Cloudflare. The pages in web/ are served by Cloudflare itself; only /api/ comes here.
import { DurableObject } from 'cloudflare:workers';
import { handle } from './api/handler.js';
import { kvStore } from './api/kv-store.js';
import { Meter, LIMITS } from './api/meter.js';

/** One copy of this serves the whole site. It counts what is spent, and keeps the details of shared takes and their replies. */
export class Counter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kept (key TEXT PRIMARY KEY, body BLOB, until INTEGER NOT NULL)');
    const saved = ctx.storage.kv.get('meter');
    this.salt = ctx.storage.kv.get('salt');
    if (!this.salt) ctx.storage.kv.put('salt', this.salt = crypto.randomUUID());
    this.meter = new Meter(saved, { ...LIMITS, day: Number(env.DAILY_RUPEES) * 100 || LIMITS.day });
  }
  /** An address is only kept scrambled, and is dropped with the first request of the next day. */
  async who(ip) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${this.salt}|${ip}`));
    return [...new Uint8Array(hash, 0, 9)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  save(answer) { this.ctx.storage.kv.put('meter', this.meter.s); return answer ?? null; }
  async spend(ip, paise) { const who = await this.who(ip); return this.save(this.meter.spend(who, paise, Date.now())); }
  async hold(ip, job, paise) { const who = await this.who(ip); return this.save(this.meter.hold(who, job, paise)); }
  settle(job, paise) { return this.save(this.meter.settle(job, paise)); }
  async room(ip, take, bytes, until) { const who = await this.who(ip); return this.save(this.meter.room(who, take, bytes, until, Date.now())); }

  // The index of shared takes. See api/kv-store.js.
  all(query, ...values) { return this.ctx.storage.sql.exec(query, ...values).toArray(); }
  async put(key, body, until) {
    this.all('INSERT OR REPLACE INTO kept VALUES (?, ?, ?)', key, body, until);
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(until);
  }
  get(key) {
    const [row] = this.all('SELECT body FROM kept WHERE key = ? AND until > ?', key, Date.now());
    return row?.body ? new Uint8Array(row.body) : null;
  }
  list(prefix) { return this.all('SELECT key FROM kept WHERE substr(key, 1, ?) = ? AND until > ?', prefix.length, prefix, Date.now()).map((r) => r.key); }
  remove(prefix) {
    const keys = this.all('DELETE FROM kept WHERE substr(key, 1, ?) = ? RETURNING key', prefix.length, prefix).map((r) => r.key);
    this.save(this.meter.free(prefix.slice(0, -1)));
    return keys;
  }
  /** Wakes up to delete what is past its date. KV deletes the recordings by itself. */
  async alarm() {
    this.all('DELETE FROM kept WHERE until <= ?', Date.now());
    const [next] = this.all('SELECT min(until) AS at FROM kept');
    if (next?.at) await this.ctx.storage.setAlarm(next.at);
  }
}

/** A home gets a whole block of IPv6 addresses, so the first half stands for the visitor. */
const visitor = (request) => {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  return ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip;
};

export default {
  async fetch(request, env) {
    const ip = visitor(request), counter = env.COUNTER.get(env.COUNTER.idFromName('all'));
    try {
      return await handle(request, {
        SARVAM_API_KEY: env.SARVAM_API_KEY,
        STORE: kvStore(env.TAKES, counter),
        spend: (paise) => counter.spend(ip, paise),
        hold: (job, paise) => counter.hold(ip, job, paise),
        settle: (job, paise) => counter.settle(job, paise),
        room: (take, bytes, until) => counter.room(ip, take, bytes, until),
      });
    } catch (e) {
      console.error('Request failed:', e.name);
      return Response.json({ error: 'That did not work. Try again.' }, { status: 500 });
    }
  },
};
