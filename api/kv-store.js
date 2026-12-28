// Keeps shared takes on Cloudflare. Recordings go in KV, which is made for large files but can take a minute to
// notice a change. So the details and replies, and the list of what exists, go in `index`, which is always up to date.
const isMedia = (key) => /^[A-Za-z0-9_-]{22}\/(take$|demo-)/.test(key);

/** `index` has put(key, bytes or null, until), get(key), list(prefix) and remove(prefix), which returns the keys it removed. */
export function kvStore(kv, index) {
  return {
    /** `body` can be bytes, or a stream for a recording. `until` is a time in milliseconds, when it is deleted by itself. */
    async put(key, body, until) {
      await index.put(key, isMedia(key) ? null : body, until);
      if (isMedia(key)) await kv.put(key, body, { expiration: Math.max(Math.ceil(until / 1000), Math.ceil(Date.now() / 1000) + 61) });
    },
    async get(key) {
      if (!isMedia(key)) return index.get(key);
      const b = await kv.get(key, 'arrayBuffer');
      return b && new Uint8Array(b);
    },
    /** A whole recording, passed on without unpacking it. */
    stream: (key) => kv.get(key, 'stream'),
    list: (prefix) => index.list(prefix),
    /** Only ever removes one take's own recordings. */
    async remove(prefix) {
      if (!/^[A-Za-z0-9_-]{22}\/$/.test(prefix)) throw new Error('Refusing to remove that');
      await Promise.all((await index.remove(prefix)).filter(isMedia).map((k) => kv.delete(k)));
    },
  };
}
