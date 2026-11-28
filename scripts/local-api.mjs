// API local para lanzar la recopilación desde la interfaz cuando la app corre en tu PC
// (npm run dev o npm start). No existe en GitHub Pages: allí la recopilación la hace GitHub Actions.
// Seguridad: solo escucha en 127.0.0.1, solo acepta POST con cabecera propia y origen local,
// y ejecuta únicamente scripts/collect.mjs (sin parámetros del usuario).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let running = null;

function send(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function isLocalOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // mismo origen en algunos navegadores
  try {
    const h = new URL(origin).hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
  } catch {
    return false;
  }
}

export function localApi(req, res, next) {
  const url = (req.url || '').split('?')[0];
  if (!url.endsWith('/api/status') && !url.endsWith('/api/collect')) return next?.();
  if (url.endsWith('/api/status')) return send(res, 200, { collector: true, running: !!running });
  if (req.method !== 'POST' || req.headers['x-radar'] !== '1' || !isLocalOrigin(req)) {
    return send(res, 403, { message: 'Solicitud no permitida.' });
  }
  if (running) return send(res, 409, { message: 'Ya hay una recopilación en curso.' });
  const started = Date.now();
  const lines = [];
  running = spawn(process.execPath, [path.join(ROOT, 'scripts', 'collect.mjs'), '--trigger=local-ui'], { cwd: ROOT, env: process.env });
  running.stdout.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean)));
  running.stderr.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean)));
  running.on('close', (code) => {
    running = null;
    const secs = Math.round((Date.now() - started) / 1000);
    const last = lines.filter((l) => /Listo|fallaron|inválidos/.test(l)).pop() || lines[lines.length - 1] || '';
    send(res, code === 0 ? 200 : 500, {
      ok: code === 0,
      message: code === 0 ? `Recopilación terminada en ${secs} s. ${last.replace(/^\[[\d:]+\]\s*/, '')}` : `La recopilación terminó con errores (código ${code}). ${last}`,
      log: lines.slice(-60),
    });
  });
}
