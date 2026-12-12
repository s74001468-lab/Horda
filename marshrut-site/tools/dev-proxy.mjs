// Локальная проверка сайта с сервером: node tools/dev-proxy.mjs
// Отдаёт dist/index.html по адресу / и проксирует /api/ на http://127.0.0.1:${API_PORT||3000}.
// PORT (по умолчанию 8080), API_PORT (по умолчанию 3000). Без зависимостей.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = join(here, '..', 'dist', 'index.html');
const PORT = Number(process.env.PORT || 8080);
const API_PORT = Number(process.env.API_PORT || 3000);

const server = http.createServer(async (req, res) => {
  const url = req.url || '/';
  if (url.startsWith('/api/')) {
    const headers = { ...req.headers, host: `127.0.0.1:${API_PORT}` };
    const up = http.request({ host: '127.0.0.1', port: API_PORT, method: req.method, path: url, headers }, r => {
      res.writeHead(r.statusCode || 502, r.headers); // set-cookie и прочие заголовки идут как есть
      r.pipe(res);
    });
    up.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
      res.end('{"error":"api недоступен"}');
    });
    req.pipe(up);
    return;
  }
  const path = url.split('?')[0];
  if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
    try {
      const body = await readFile(PAGE);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('нет dist/index.html, запустите python3 build.py');
    }
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('not found');
});

server.listen(PORT, () => console.log(`http://localhost:${PORT} -> /api/ на 127.0.0.1:${API_PORT}`));
