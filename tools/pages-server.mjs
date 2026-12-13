// Serves dist/ the way GitHub Pages does: inside /halfsecond/, with no special headers.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (!p.startsWith('/halfsecond/')) { r.writeHead(404); return r.end(); }
  const f = normalize(p.slice(12) || 'index.html');
  try { const b = await readFile(join('dist', f)); r.writeHead(200, { 'Content-Type': types[extname(f)] ?? 'application/octet-stream', 'Content-Length': b.length }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
}).listen(5197);
