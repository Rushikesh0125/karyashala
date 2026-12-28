// Keeps shared takes in a folder on this computer. The hosted version uses kv-store.js instead.
import fs from 'node:fs/promises';
import path from 'node:path';

export function diskStore(root) {
  const at = (key) => path.join(root, ...key.split('/'));
  return {
    async put(key, body) { // bytes or a stream
      await fs.mkdir(path.dirname(at(key)), { recursive: true });
      await fs.writeFile(at(key), new Uint8Array(await new Response(body).arrayBuffer()));
    },
    get: (key) => fs.readFile(at(key)).then((b) => new Uint8Array(b), (e) => { if (e.code === 'ENOENT') return null; throw e; }),
    async list(prefix) {
      const [dir, start] = prefix.split('/');
      const folders = dir ? [dir] : await fs.readdir(root).catch(() => []);
      const found = await Promise.all(folders.map(async (d) => (await fs.readdir(path.join(root, d)).catch(() => [])).map((f) => `${d}/${f}`)));
      return found.flat().filter((k) => !start || k.startsWith(prefix));
    },
    /** Only ever removes one take's own folder. */
    async remove(prefix) {
      if (!/^[A-Za-z0-9_-]{22}\/$/.test(prefix)) throw new Error('Refusing to remove that');
      await fs.rm(at(prefix.slice(0, -1)), { recursive: true, force: true });
    },
  };
}
