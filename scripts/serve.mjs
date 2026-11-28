// Servidor local de producción: sirve dist/ y la API local de recopilación.
// Uso: npm run build && npm start   → http://127.0.0.1:4317
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localApi } from './local-api.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'public', 'data');
const PORT = Number(process.env.PORT || 4317);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };

if (!fs.existsSync(DIST)) {
  console.error('Falta dist/. Ejecuta primero: npm run build');
  process.exit(1);
}

http
  .createServer((req, res) => {
    localApi(req, res, () => {
      let rel = decodeURIComponent((req.url || '/').split('?')[0]);
      if (rel === '/') rel = '/index.html';
      // Los datos se sirven desde public/data para ver al momento lo que escribe el recolector.
      const base = rel.startsWith('/data/') ? DATA : DIST;
      const file = path.normalize(path.join(base, rel.startsWith('/data/') ? rel.slice(5) : rel));
      if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.statusCode = 404;
        return res.end('No encontrado');
      }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      if (rel.startsWith('/data/')) res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(file).pipe(res);
    });
  })
  .listen(PORT, '127.0.0.1', () => console.log(`Crypto Opportunity Radar en http://127.0.0.1:${PORT}`));
