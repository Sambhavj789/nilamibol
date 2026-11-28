// Small static server with no dependencies. Serves only the app's own files.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const ALLOWED = /^\/(index\.html|styles\.css|src\/[a-z]+\.js)$/;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const path = pathname === '/' ? '/index.html' : pathname;
  if (!ALLOWED.test(path)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(new URL(`.${path}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': `${TYPES[path.split('.').pop()]}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(PORT, HOST, () => console.log(`NilamiBol is running: http://localhost:${PORT}`));

process.on('SIGTERM', () => process.exit(0));
