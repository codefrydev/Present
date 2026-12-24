// Serves out/ under the same sub-path GitHub Pages uses, so base-path mistakes show up locally.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
const port = Number(process.env.PORT ?? 4173);
const root = join(process.cwd(), 'out');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
};

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const send = async (file, code = 200) => {
    const type = types[extname(file)] ?? 'application/octet-stream';
    const body = await readFile(file);
    // GitHub Pages compresses text too, so speed measured here is realistic.
    const zip = /text|json|xml|svg/.test(type) && /gzip/.test(req.headers['accept-encoding'] ?? '');
    res.writeHead(code, { 'content-type': type, ...(zip && { 'content-encoding': 'gzip' }) }).end(zip ? gzipSync(body) : body);
  };
  try {
    if (base && path !== base && !path.startsWith(`${base}/`)) throw new Error('outside base path');
    let file = join(root, normalize(path.slice(base.length) || '/'));
    if (!file.startsWith(root)) throw new Error('outside root');
    if ((await stat(file)).isDirectory()) {
      if (!path.endsWith('/')) return res.writeHead(301, { location: `${path}/` }).end();
      file = join(file, 'index.html');
    }
    await send(file);
  } catch {
    await send(join(root, '404.html'), 404).catch(() => res.writeHead(404).end('Not found'));
  }
}).listen(port, () => console.log(`Serving out/ at http://localhost:${port}${base}/`));
