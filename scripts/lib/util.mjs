// Utilidades del recolector: HTTP con límites, RSS, hashes y archivos.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const nowIso = () => new Date().toISOString();
export const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

// Escritura atómica: primero a un temporal y luego renombrar, para no dejar JSON a medias.
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

export function daysBetween(a, b) {
  return Math.abs(new Date(b).getTime() - new Date(a).getTime()) / 86400000;
}

// ---- Límite de solicitudes por host ----
const hostNext = new Map();
const HOST_GAP_MS = {
  'api.coingecko.com': 6500, // API pública sin clave: ~10 llamadas/min
  'pro-api.coingecko.com': 1200,
  'api.github.com': 1100,
};
const DEFAULT_GAP_MS = 400;

async function waitForHost(host, gapOverride) {
  const gap = gapOverride ?? HOST_GAP_MS[host] ?? DEFAULT_GAP_MS;
  const now = Date.now();
  const next = hostNext.get(host) ?? 0;
  const wait = Math.max(0, next - now);
  hostNext.set(host, Math.max(now, next) + gap);
  if (wait) await sleep(wait);
}

/**
 * fetch con tiempo límite, reintentos (429/5xx/red) y espaciado por host.
 * Devuelve { ok, status, url, text, json, error, headers }. Nunca lanza.
 */
export async function http(url, opts = {}) {
  const { timeout = 20000, retries = 2, headers = {}, json = false, maxBytes = 2_000_000, gap } = opts;
  let host;
  try {
    host = new URL(url).host;
  } catch {
    return { ok: false, status: null, url, text: '', json: null, error: 'URL inválida' };
  }
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    await waitForHost(host, gap);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: ctrl.signal,
        headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en,es;q=0.8', ...headers },
      });
      const status = res.status;
      if ((status === 429 || status >= 500) && attempt < retries) {
        const ra = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra, 90) * 1000 : 4000 * (attempt + 1));
        continue;
      }
      let text = await res.text();
      if (text.length > maxBytes) text = text.slice(0, maxBytes);
      let parsed = null;
      if (json) {
        try {
          parsed = JSON.parse(text);
        } catch {
          return { ok: false, status, url: res.url, text, json: null, error: 'Respuesta no es JSON', headers: res.headers };
        }
      }
      return { ok: res.ok, status, url: res.url, text, json: parsed, error: res.ok ? null : `HTTP ${status}`, headers: res.headers };
    } catch (e) {
      lastErr = e.name === 'AbortError' ? 'Tiempo de espera agotado' : (e.cause?.code || e.message);
      if (attempt < retries) await sleep(3000 * (attempt + 1));
    } finally {
      clearTimeout(t);
    }
  }
  return { ok: false, status: null, url, text: '', json: null, error: String(lastErr) };
}

// ---- Texto ----
export function htmlToText(html) {
  return html
    .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Texto estable para detectar cambios: quita marcas de tiempo, hashes de build y tokens de caché.
export function normalizeForHash(text) {
  return text
    .replace(/\b\d{4}-\d{2}-\d{2}T[\d:.]+Z?\b/g, '')
    .replace(/\b[a-f0-9]{24,}\b/gi, '')
    .replace(/[?&](v|t|ts|cache|_)=[\w.-]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeEntities(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .trim();
}

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decodeEntities(m[1]) : '';
};

/** Analiza RSS 2.0 y Atom. Devuelve [{ title, link, date, summary }]. */
export function parseFeed(xml) {
  const items = [];
  const rss = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  for (const b of rss) {
    const d = tag(b, 'pubDate') || tag(b, 'dc:date');
    items.push({
      title: tag(b, 'title'),
      link: tag(b, 'link') || (b.match(/<guid[^>]*>([^<]+)<\/guid>/i) || [])[1] || '',
      date: d ? safeIso(d) : null,
      summary: htmlToText(tag(b, 'description')).slice(0, 400),
    });
  }
  const atom = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of atom) {
    const href = (b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '';
    const d = tag(b, 'updated') || tag(b, 'published');
    items.push({
      title: htmlToText(tag(b, 'title')),
      link: decodeEntities(href),
      date: d ? safeIso(d) : null,
      summary: htmlToText(tag(b, 'summary') || tag(b, 'content')).slice(0, 400),
    });
  }
  return items.filter((i) => i.title && i.link);
}

export function safeIso(d) {
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? null : t.toISOString();
}

/** Busca enlaces RSS/Atom anunciados en el HTML de una página. */
export function findFeedLinks(html, baseUrl) {
  const out = [];
  const re = /<link[^>]+rel=["']alternate["'][^>]*>/gi;
  for (const m of html.match(re) || []) {
    if (!/type=["']application\/(rss|atom)\+xml["']/i.test(m)) continue;
    const href = (m.match(/href=["']([^"']+)["']/i) || [])[1];
    if (!href) continue;
    try {
      out.push(new URL(decodeEntities(href), baseUrl).toString());
    } catch {
      /* ignorar */
    }
  }
  return [...new Set(out)];
}

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

/** Dominio registrable aproximado (últimas dos etiquetas). Suficiente para comparar sitios oficiales. */
export function rootDomain(url) {
  const d = domainOf(url);
  if (!d) return null;
  const parts = d.split('.');
  return parts.slice(-2).join('.');
}

export const slug = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
