// Renders the scene images: node posters/render.mjs, then open http://localhost:8131
// The page traces light on the graphics card and saves each picture into web/art.
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
http.createServer(async (req, res) => {
  const save = /^\/save\/([a-z]{1,20}(?:-wide)?)$/.exec(req.url);
  if (req.method === 'POST' && save && req.headers.origin === 'http://localhost:8131') {
    const parts = [];
    for await (const c of req) parts.push(c);
    fs.writeFileSync(here(`../web/art/${save[1]}.webp`), Buffer.concat(parts));
    return res.end('ok');
  }
  const file = { '/': 'index.html', '/scenes.glsl': 'scenes.glsl' }[req.url.split('?')[0]];
  if (!file) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': file.endsWith('html') ? 'text/html' : 'text/plain', 'cache-control': 'no-store' });
  fs.createReadStream(here(file)).pipe(res);
}).listen(8131, '127.0.0.1', () => console.log('Open http://localhost:8131'));
