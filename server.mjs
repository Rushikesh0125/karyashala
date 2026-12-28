// Runs the app on this computer: node server.mjs, then open http://localhost:8130
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './api/handler.js';
import { sweep } from './api/takes.js';
import { diskStore } from './api/disk-store.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(root, 'web');
const port = Number(process.env.PORT) || 8130;
if (!process.env.SARVAM_API_KEY && fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));

const env = { SARVAM_API_KEY: process.env.SARVAM_API_KEY, STORE: diskStore(path.join(root, 'takes')) };
const tidy = () => sweep(env.STORE).catch((e) => console.error('Could not clear old takes:', e.message));
tidy();
setInterval(tidy, 3_600_000).unref();

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) {
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req;
      const out = await handle(new Request(url, { method: req.method, headers: req.headers, body, duplex: 'half' }), env);
      res.writeHead(out.status, Object.fromEntries(out.headers));
      return res.end(Buffer.from(await out.arrayBuffer()));
    }
    const file = path.join(web, path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
    if (!file.startsWith(web + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e.message);
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
}).listen(port, '127.0.0.1', () => console.log(`The Prompter is at http://localhost:${port}`));
