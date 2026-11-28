// Recolector del radar. Lo ejecuta GitHub Actions cada semana, y también puede lanzarse
// a mano (npm run collect) o desde la interfaz cuando la app corre en tu PC.
//
// Qué hace:
//  1. Valida data/projects.json (datos curados con fuentes). Si hay errores, no publica nada.
//  2. Revisa cada proyecto: web oficial, repositorio de GitHub, páginas de requisitos vigiladas,
//     feed oficial (RSS/Atom) y ficha de mercado en CoinGecko.
//  3. Descubre candidatos nuevos: categoría DePIN de CoinGecko, búsqueda de GitHub y titulares de prensa.
//  4. Compara con la ejecución anterior y genera eventos (alertas).
//  5. Escribe public/data/{radar,discoveries,events,runs}.json.
//
// Variables de entorno opcionales: GITHUB_TOKEN, COINGECKO_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  http, readJson, writeJson, nowIso, sha1, sha256, htmlToText, normalizeForHash, parseFeed,
  findFeedLinks, rootDomain, daysBetween, slug,
} from './lib/util.mjs';
import { validateCurated } from './lib/validate.mjs';
import { classifyTitle, guessCategory, keywordRegex, eventId, EVENT_TITLES, looksLikeFarmingRepo, domainWarnings } from './lib/detect.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data');
const FILES = {
  curated: path.join(ROOT, 'data', 'projects.json'),
  config: path.join(ROOT, 'data', 'sources.json'),
  radar: path.join(OUT, 'radar.json'),
  discoveries: path.join(OUT, 'discoveries.json'),
  events: path.join(OUT, 'events.json'),
  runs: path.join(OUT, 'runs.json'),
};

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
const TRIGGER = args.trigger || process.env.RADAR_TRIGGER || (process.env.GITHUB_EVENT_NAME ? `github:${process.env.GITHUB_EVENT_NAME}` : 'local');
const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...a);

const GH_HEADERS = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};
const CG_KEY = process.env.COINGECKO_API_KEY || '';
const CG_BASE = CG_KEY && process.env.COINGECKO_PRO === '1' ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const CG_HEADERS = CG_KEY ? (CG_BASE.includes('pro-api') ? { 'x-cg-pro-api-key': CG_KEY } : { 'x-cg-demo-api-key': CG_KEY }) : {};

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx], idx);
      }
    }),
  );
  return out;
}

async function main() {
  const startedAt = nowIso();
  const curated = readJson(FILES.curated, null);
  const errors = validateCurated(curated);
  if (errors.length) {
    console.error('Datos curados inválidos; no se publica nada:\n - ' + errors.join('\n - '));
    process.exit(1);
  }
  const config = readJson(FILES.config, {});
  const T = config.thresholds || {};
  const prevRadar = readJson(FILES.radar, { version: 1, generatedAt: null, run: null, projects: {} });
  const prevDisc = readJson(FILES.discoveries, { generatedAt: null, baselineAt: null, lastRunAt: null, candidates: [] });
  const prevEvents = readJson(FILES.events, { events: [] });
  const prevRuns = readJson(FILES.runs, { runs: [] });
  const firstRun = !prevRadar.generatedAt;

  const projects = curated.projects;
  const signals = {};
  for (const p of projects) {
    const old = prevRadar.projects?.[p.id] || {};
    signals[p.id] = { site: old.site ?? null, github: old.github ?? null, market: old.market ?? null, watch: old.watch ?? [], feed: old.feed ?? null };
  }

  // Dominios oficiales de un proyecto: enlaces, fuentes y monitor.officialDomains.
  const officialRoots = (p) => new Set([
    ...Object.values(p.links).filter(Boolean), ...p.sources.map((x) => x.url),
  ].map(rootDomain).concat((p.monitor.officialDomains || []).map((d) => rootDomain('https://' + d))).filter(Boolean));
  // ¿Alguna de estas URLs pertenece al proyecto? Si no coincide a primera vista, sigue la redirección.
  async function homeMatches(p, homes) {
    if (!homes.length) return null;
    const roots = officialRoots(p);
    if (homes.some((h) => roots.has(rootDomain(h)))) return true;
    for (const h of homes.slice(0, 2)) {
      const r = await http(h, { timeout: 15000, retries: 0 });
      if (r.url && roots.has(rootDomain(r.url))) return true;
    }
    return false;
  }

  const sourceRuns = [];
  const runErrors = [];
  const knownEventIds = new Set(prevEvents.events.map((e) => e.id));
  const newEvents = [];
  // Valor anterior y nuevo del cambio que describe el siguiente evento (se consume en addEvent).
  let nextChange = null;
  const setChange = (field, before, after) => { nextChange = { field, before: before ?? null, after: after ?? null }; };
  const addEvent = (type, projectId, key, detail, source, { verified = false, origin = 'auto', date = nowIso(), title } = {}) => {
    const change = nextChange;
    nextChange = null;
    const id = eventId(type, projectId, key);
    if (knownEventIds.has(id)) return;
    knownEventIds.add(id);
    const pname = projectId ? projects.find((p) => p.id === projectId)?.name : null;
    newEvents.push({
      id, date, projectId, type,
      title: title || (pname ? `${pname}: ${EVENT_TITLES[type].toLowerCase()}` : EVENT_TITLES[type]),
      detail, source, verified, origin, ...(change ? { change } : {}),
    });
  };

  const ONLY = args.only ? String(args.only).split(',') : null;
  async function runSource(id, name, fn) {
    if (ONLY && !ONLY.includes(id)) return;
    const t0 = Date.now();
    log(`→ ${name}`);
    try {
      const items = await fn();
      sourceRuns.push({ id, name, ok: true, items: items ?? 0, ms: Date.now() - t0, error: null });
      log(`  ✓ ${name}: ${items ?? 0} elementos (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } catch (e) {
      const msg = e?.message || String(e);
      sourceRuns.push({ id, name, ok: false, items: 0, ms: Date.now() - t0, error: msg });
      runErrors.push(`${name}: ${msg}`);
      log(`  ✗ ${name}: ${msg}`);
    }
  }

  // ---------- 1. Sitios oficiales ----------
  const siteHtml = {};
  await runSource('sites', 'Sitios oficiales', async () => {
    let okCount = 0;
    await pool(projects, 5, async (p) => {
      const r = await http(p.links.website, { timeout: 25000, retries: 1 });
      const prev = signals[p.id].site;
      const ok = r.ok;
      // 401/403/429: el servidor responde pero rechaza revisiones automáticas. No cuenta como caída.
      const blocked = !ok && [401, 403, 429].includes(r.status);
      const failStreak = ok || blocked ? 0 : (prev?.failStreak ?? 0) + 1;
      const now = nowIso();
      signals[p.id].site = {
        url: p.links.website, ok, blocked, status: r.status, finalUrl: r.url || null, error: r.error,
        checkedAt: now, lastOkAt: ok || blocked ? now : prev?.lastOkAt ?? null, failStreak,
      };
      if (blocked) okCount++;
      if (ok) {
        okCount++;
        siteHtml[p.id] = { html: r.text, url: r.url };
        const text = htmlToText(r.text).slice(0, 5000);
        if (/\b(this domain (is|may be) for sale|buy this domain|domain parked|parked free)\b/i.test(text)) {
          addEvent('suspicious', p.id, 'parked:' + rootDomain(r.url), 'El sitio oficial parece un dominio aparcado o en venta.', { name: 'Sitio oficial', url: p.links.website }, { verified: true });
        }
        const fromRoot = rootDomain(p.links.website);
        const toRoot = rootDomain(r.url);
        const prevRoot = prev?.finalUrl ? rootDomain(prev.finalUrl) : fromRoot;
        if (toRoot && fromRoot && toRoot !== fromRoot && toRoot !== prevRoot) {
          setChange('Dominio del sitio oficial', prevRoot, toRoot); addEvent('status-change', p.id, 'redirect:' + toRoot, `El sitio oficial ahora redirige a ${toRoot}. Revisa si el proyecto cambió de nombre o de modelo.`, { name: 'Sitio oficial', url: p.links.website }, { verified: true });
        }
        if ((prev?.failStreak ?? 0) >= (T.siteFailStreakAlert ?? 2)) {
          setChange('Sitio oficial', `Sin respuesta (${prev.failStreak} revisiones seguidas)`, 'Responde'); addEvent('site-recovered', p.id, 'up:' + now.slice(0, 10), 'El sitio oficial vuelve a responder.', { name: 'Sitio oficial', url: p.links.website }, { verified: true });
        }
      } else if (failStreak === (T.siteFailStreakAlert ?? 2)) {
        setChange('Sitio oficial', prev?.lastOkAt ? `Respondía (última vez ${prev.lastOkAt.slice(0, 10)})` : 'Sin dato previo', `Sin respuesta: ${r.error}`); addEvent('site-down', p.id, 'down:' + now.slice(0, 10), `El sitio oficial no responde en ${failStreak} revisiones seguidas (${r.error}). Puede ser temporal o una señal de abandono.`, { name: 'Sitio oficial', url: p.links.website }, { verified: true });
      }
    });
    if (okCount === 0) throw new Error('Ningún sitio respondió (¿sin conexión?)');
    return okCount;
  });

  // ---------- 2. Repositorios de GitHub ----------
  await runSource('github-repos', 'Repositorios de GitHub', async () => {
    const list = projects.filter((p) => p.monitor.githubRepo);
    let ok = 0;
    for (const p of list) {
      const r = await http(`https://api.github.com/repos/${p.monitor.githubRepo}`, { json: true, headers: GH_HEADERS, retries: 1 });
      const prev = signals[p.id].github;
      if (r.ok && r.json) {
        ok++;
        signals[p.id].github = { repo: p.monitor.githubRepo, pushedAt: r.json.pushed_at, stars: r.json.stargazers_count, archived: !!r.json.archived, checkedAt: nowIso(), error: null };
        if (r.json.archived && !prev?.archived) {
          setChange('Repositorio', 'Activo', 'Archivado'); addEvent('stale', p.id, 'archived:' + p.monitor.githubRepo, `El repositorio ${p.monitor.githubRepo} está archivado.`, { name: 'GitHub', url: `https://github.com/${p.monitor.githubRepo}` }, { verified: true });
        }
      } else {
        signals[p.id].github = { ...(prev || { repo: p.monitor.githubRepo, pushedAt: null, stars: null, archived: false }), checkedAt: nowIso(), error: r.error };
        if (r.status === 403 || r.status === 429) throw new Error('Límite de la API de GitHub alcanzado (configura GITHUB_TOKEN)');
      }
    }
    return ok;
  });

  // ---------- 3. Páginas vigiladas (requisitos, condiciones) ----------
  await runSource('watch', 'Páginas de requisitos vigiladas', async () => {
    let ok = 0;
    const jobs = projects.flatMap((p) => p.monitor.watch.map((url) => ({ p, url })));
    await pool(jobs, 4, async ({ p, url }) => {
      const r = await http(url, { timeout: 25000, retries: 1 });
      const prev = (signals[p.id].watch || []).find((w) => w.url === url);
      const now = nowIso();
      let entry;
      if (r.ok) {
        ok++;
        const isHtml = /<html|<body|<div/i.test(r.text.slice(0, 3000));
        const text = normalizeForHash(isHtml ? htmlToText(r.text) : r.text);
        const monitorable = text.length >= 300;
        const hash = sha256(text);
        const changed = prev?.hash && prev.monitorable && monitorable && prev.hash !== hash;
        // Antirrepetición: si la misma página ya generó un aviso en los últimos 3 días, se actualiza el hash sin avisar otra vez.
        const cooling = changed && prev.changedAt && Date.now() - Date.parse(prev.changedAt) < 3 * 86400000;
        entry = { url, ok: true, hash, length: text.length, monitorable, changedAt: changed ? now : prev?.changedAt ?? null, checkedAt: now };
        if (changed && !cooling) {
          setChange('Contenido de la página (no se guarda el texto)', `${prev.length} caracteres · huella ${prev.hash.slice(0, 8)}`, `${text.length} caracteres · huella ${hash.slice(0, 8)}`);
          addEvent('requirements-change', p.id, 'watch:' + url + ':' + hash.slice(0, 12), 'Cambió el contenido de una página oficial vigilada (requisitos o condiciones). Revísala y actualiza la ficha si corresponde.', { name: 'Página oficial', url }, { verified: true });
        }
      } else {
        entry = { ...(prev || { hash: null, length: 0, monitorable: false, changedAt: null }), url, ok: false, checkedAt: now };
      }
      signals[p.id].watch = [...(signals[p.id].watch || []).filter((w) => w.url !== url && p.monitor.watch.includes(w.url)), entry];
    });
    return ok;
  });

  // ---------- 4. Feeds oficiales ----------
  const lookbackNews = (config.news?.lookbackDays ?? 21);
  if (config.officialFeeds?.enabled !== false) {
    await runSource('official-feeds', 'Blogs oficiales (RSS/Atom)', async () => {
      let ok = 0;
      await pool(projects, 4, async (p) => {
        const override = config.officialFeeds?.overrides?.[p.id];
        const candidates = override ? [override] : siteHtml[p.id] ? findFeedLinks(siteHtml[p.id].html, siteHtml[p.id].url) : signals[p.id].feed?.url ? [signals[p.id].feed.url] : [];
        const feedUrl = candidates.find((u) => !/comments/i.test(u));
        if (!feedUrl) return;
        const r = await http(feedUrl, { timeout: 20000, retries: 1 });
        if (!r.ok) return;
        const items = parseFeed(r.text).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        if (!items.length) return;
        ok++;
        const prev = signals[p.id].feed;
        const since = prev?.latestDate || new Date(Date.now() - lookbackNews * 86400000).toISOString();
        for (const it of items.filter((i) => i.date && i.date > since).slice(0, 10)) {
          const type = classifyTitle(`${it.title} ${it.summary}`);
          if (!type) continue;
          setChange('Publicación oficial', null, it.title); addEvent(type, p.id, 'feed:' + it.link, `${it.title}`, { name: 'Blog oficial', url: it.link }, { verified: true, date: it.date });
        }
        signals[p.id].feed = { url: feedUrl, latestTitle: items[0].title, latestDate: items[0].date, latestLink: items[0].link, checkedAt: nowIso() };
      });
      return ok;
    });
  }

  // ---------- 5. Mercado (CoinGecko) para proyectos seguidos ----------
  const trackedCoins = projects.filter((p) => p.token.coingeckoId);
  if (config.coingecko?.enabled !== false) {
    await runSource('coingecko-tracked', 'Precios y tokens (CoinGecko)', async () => {
      const ids = trackedCoins.map((p) => p.token.coingeckoId).join(',');
      const r = await http(`${CG_BASE}/coins/markets?vs_currency=usd&ids=${ids}&price_change_percentage=7d`, { json: true, headers: CG_HEADERS, retries: 3 });
      if (!r.ok || !Array.isArray(r.json)) throw new Error(r.error || 'respuesta inesperada');
      const byId = Object.fromEntries(r.json.map((c) => [c.id, c]));
      const verifyDays = config.coingecko?.verifyHomepageEveryDays ?? 28;
      for (const p of trackedCoins) {
        const c = byId[p.token.coingeckoId];
        const prev = signals[p.id].market;
        if (!c) continue;
        let homepage = prev?.homepage ?? null;
        let homepageMatch = prev?.homepageMatch ?? null;
        if (!prev?.homepage || !prev?.checkedAt || daysBetween(prev.checkedAt, nowIso()) > verifyDays || prev.homepageMatch === null) {
          const d = await http(`${CG_BASE}/coins/${c.id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`, { json: true, headers: CG_HEADERS, retries: 2 });
          if (d.ok && d.json?.links) {
            const homes = (d.json.links.homepage || []).filter(Boolean);
            homepage = homes[0] || null;
            homepageMatch = await homeMatches(p, homes);
            if (homepageMatch === false && prev?.homepageMatch !== false) {
              setChange('Web enlazada en CoinGecko', prev?.homepage ?? null, homepage); addEvent('suspicious', p.id, 'cg-home:' + rootDomain(homepage), `La ficha de CoinGecko (${c.id}) enlaza a ${homepage}, que no coincide con el dominio oficial registrado. Comprueba que sea el mismo proyecto.`, { name: 'CoinGecko', url: `https://www.coingecko.com/en/coins/${c.id}` });
            }
          }
        }
        signals[p.id].market = {
          id: c.id, symbol: (c.symbol || '').toUpperCase(), name: c.name, image: c.image || null,
          priceUsd: c.current_price ?? null, marketCap: c.market_cap ?? null, rank: c.market_cap_rank ?? null,
          change7d: c.price_change_percentage_7d_in_currency ?? null, homepage, homepageMatch, checkedAt: nowIso(),
        };
        // Un token que la ficha ya declara (coingeckoId) no es una novedad: los tokens nuevos se detectan en «coingecko-token-search».
      }
      return r.json.length;
    });

    // Proyectos sin token: ¿apareció uno con el mismo nombre y web oficial?
    await runSource('coingecko-token-search', 'Búsqueda de tokens nuevos (CoinGecko)', async () => {
      const list = projects.filter((p) => !p.token.coingeckoId);
      let found = 0;
      for (const p of list) {
        const base = p.name.replace(/\s*\(.*\)\s*/g, '').replace(/\b(network|protocol)\b/gi, '').trim();
        const r = await http(`${CG_BASE}/search?query=${encodeURIComponent(base)}`, { json: true, headers: CG_HEADERS, retries: 2 });
        if (!r.ok) throw new Error(r.error || 'búsqueda fallida');
        const want = slug(base);
        const hit = (r.json?.coins || []).find((c) => slug(c.name).startsWith(want) || slug(c.name) === slug(p.name));
        if (!hit) continue;
        const d = await http(`${CG_BASE}/coins/${hit.id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`, { json: true, headers: CG_HEADERS, retries: 2 });
        if (!d.ok) continue;
        const homes = (d.json?.links?.homepage || []).filter(Boolean);
        if ((await homeMatches(p, homes)) !== true) continue; // mismo nombre pero otro proyecto: se ignora
        found++;
        const md = d.json.market_data || {};
        signals[p.id].market = {
          id: hit.id, symbol: (hit.symbol || '').toUpperCase(), name: hit.name, image: d.json.image?.large || null,
          priceUsd: md.current_price?.usd ?? null, marketCap: md.market_cap?.usd ?? null, rank: d.json.market_cap_rank ?? null,
          change7d: md.price_change_percentage_7d ?? null, homepage: homes[0] || null, homepageMatch: true, checkedAt: nowIso(),
        };
        const priced = md.current_price?.usd != null;
        addEvent('token-launch', p.id, 'cg:' + hit.id, priced
          ? `Se detectó el token ${hit.symbol?.toUpperCase()} en CoinGecko, con precio de mercado, y su ficha enlaza al sitio oficial. Verifícalo y actualiza la ficha curada.`
          : `CoinGecko tiene una ficha del token ${hit.symbol?.toUpperCase()} enlazada al sitio oficial, pero sin precio de mercado: puede que aún no cotice.`,
          { name: 'CoinGecko', url: `https://www.coingecko.com/en/coins/${hit.id}` });
      }
      return found;
    });
  }

  // ---------- 6. Descubrimiento ----------
  const candidates = new Map(prevDisc.candidates.map((c) => [c.key, c]));
  const nowStr = nowIso();
  const trackedCgIds = new Set(projects.map((p) => p.token.coingeckoId).filter(Boolean));
  const excludedNames = new Set((curated.excluded || []).map((x) => slug(x.name)));
  const trackedRe = projects.map((p) => ({ p, re: keywordRegex([...p.monitor.newsKeywords]) }));
  const trackedOrgs = new Set(projects.map((p) => (p.monitor.githubRepo || p.links.github?.replace('https://github.com/', '') || '').split('/')[0].toLowerCase()).filter(Boolean));
  const upsert = (c0) => {
    const extraWarn = domainWarnings(c0.url).filter((w) => !(c0.warnings || []).includes(w));
    const c = extraWarn.length ? { ...c0, warnings: [...(c0.warnings || []), ...extraWarn] } : c0;
    const old = candidates.get(c.key);
    candidates.set(c.key, old ? { ...old, ...c, firstSeen: old.firstSeen, baseline: old.baseline, lastSeen: nowStr } : { ...c, firstSeen: nowStr, lastSeen: nowStr });
  };

  if (config.coingecko?.enabled !== false) {
    await runSource('coingecko-categories', 'Categorías DePIN (CoinGecko)', async () => {
      let n = 0;
      const baseline = !prevDisc.baselineAt;
      for (const cat of config.coingecko.categories || []) {
        for (let page = 1; page <= (config.coingecko.maxPages || 1); page++) {
          const r = await http(`${CG_BASE}/coins/markets?vs_currency=usd&category=${cat}&per_page=250&page=${page}&order=market_cap_desc`, { json: true, headers: CG_HEADERS, retries: 3 });
          if (!r.ok || !Array.isArray(r.json)) throw new Error(r.error || 'respuesta inesperada');
          for (const c of r.json) {
            if (trackedCgIds.has(c.id) || excludedNames.has(slug(c.name))) continue;
            n++;
            const key = 'cg:' + c.id;
            const isOld = candidates.has(key);
            upsert({
              key, name: c.name, source: 'coingecko', sourceName: `CoinGecko · categoría ${cat}`,
              url: `https://www.coingecko.com/en/coins/${c.id}`,
              baseline: isOld ? candidates.get(key).baseline : baseline,
              evidence: `Token ${String(c.symbol).toUpperCase()} listado en la categoría «${cat}» (puesto ${c.market_cap_rank ?? 's/d'} por capitalización).`,
              guessCategory: null,
              warnings: ['Que un token cotice no significa que haya una forma de participar con tu PC.'],
              extra: { symbol: String(c.symbol).toUpperCase(), rank: c.market_cap_rank ?? null, priceUsd: c.current_price ?? null, image: c.image ?? null },
            });
          }
          if (r.json.length < 250) break;
        }
      }
      return n;
    });
  }

  if (config.defillama?.enabled) {
    await runSource('defillama', 'Protocolos DePIN y cómputo (DefiLlama)', async () => {
      const r = await http('https://api.llama.fi/protocols', { json: true, retries: 2, maxBytes: 40_000_000, timeout: 60000 });
      if (!r.ok || !Array.isArray(r.json)) throw new Error(r.error || 'respuesta inesperada');
      const wanted = new Set((config.defillama.categories || []).map((c) => c.toLowerCase()));
      const baseline = !prevDisc.baselineAt || !Array.from(candidates.values()).some((c) => c.source === 'defillama');
      const trackedDomains = new Set(projects.flatMap((p) => [p.links.website, ...(p.monitor.officialDomains || [])].map((u) => (u ? rootDomain(u.startsWith('http') ? u : 'https://' + u) : null)).filter(Boolean)));
      const list = r.json
        .filter((x) => wanted.has(String(x.category || '').toLowerCase()))
        .sort((a, b) => (b.listedAt || 0) - (a.listedAt || 0))
        .slice(0, config.defillama.maxItems ?? 80);
      let n = 0;
      for (const x of list) {
        if (x.gecko_id && trackedCgIds.has(x.gecko_id)) continue;
        if (excludedNames.has(slug(x.name)) || projects.some((p) => slug(p.name) === slug(x.name))) continue;
        if (x.url && trackedDomains.has(rootDomain(x.url))) continue;
        if (x.gecko_id && candidates.has('cg:' + x.gecko_id)) continue; // ya aparece por CoinGecko
        n++;
        const key = 'dl:' + slug(x.slug || x.name);
        const isOld = candidates.has(key);
        upsert({
          key, name: x.name, source: 'defillama', sourceName: `DefiLlama · ${x.category}`,
          url: x.url || `https://defillama.com/protocol/${x.slug}`, baseline: isOld ? candidates.get(key).baseline : baseline,
          evidence: `Protocolo listado en DefiLlama (categoría «${x.category}»${x.listedAt ? `, desde ${new Date(x.listedAt * 1000).toISOString().slice(0, 10)}` : ''}). ${(x.description || '').slice(0, 160)}`.trim(),
          guessCategory: guessCategory(`${x.name} ${x.category} ${x.description || ''}`),
          warnings: ['Estar en DefiLlama no implica que exista una forma de participar con tu PC ni que sea legítimo.'],
          extra: { category: x.category, listedAt: x.listedAt ? new Date(x.listedAt * 1000).toISOString().slice(0, 10) : null, chain: x.chain ?? null, symbol: x.symbol && x.symbol !== '-' ? x.symbol : null, geckoId: x.gecko_id ?? null },
        });
      }
      return n;
    });
  }

  if (config.github?.enabled !== false) {
    await runSource('github-search', 'Búsqueda de repositorios (GitHub)', async () => {
      const since = new Date(Date.now() - (config.github.lookbackDays ?? 21) * 86400000).toISOString().slice(0, 10);
      let n = 0;
      for (const q of config.github.queries || []) {
        const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(`${q} created:>${since} stars:>=${config.github.minStars ?? 5} fork:false archived:false`)}&sort=stars&order=desc&per_page=30`;
        const r = await http(url, { json: true, headers: GH_HEADERS, retries: 1, gap: process.env.GITHUB_TOKEN ? 2200 : 6500 });
        if (!r.ok) throw new Error(r.error || 'búsqueda fallida');
        for (const repo of r.json.items || []) {
          const text = `${repo.full_name} ${repo.description || ''} ${(repo.topics || []).join(' ')}`;
          if (looksLikeFarmingRepo(text, config.github.excludePattern)) continue;
          if (trackedOrgs.has(repo.owner.login.toLowerCase())) continue;
          n++;
          upsert({
            key: 'gh:' + repo.full_name.toLowerCase(), name: repo.full_name, source: 'github', sourceName: 'GitHub · búsqueda',
            url: repo.html_url, baseline: false,
            evidence: `${repo.description || 'Sin descripción'} · ★ ${repo.stargazers_count} · creado ${repo.created_at.slice(0, 10)}`,
            guessCategory: guessCategory(text),
            warnings: ['Repositorio de terceros sin verificar. No ejecutes scripts que pidan claves privadas o frases semilla.'],
            extra: { stars: repo.stargazers_count, created: repo.created_at.slice(0, 10), language: repo.language ?? null },
          });
        }
      }
      return n;
    });
  }

  if (config.news?.enabled !== false) {
    await runSource('news', 'Titulares de prensa cripto (RSS)', async () => {
      const discRe = new RegExp(config.news.discoveryPattern, 'i');
      const since = new Date(Date.now() - lookbackNews * 86400000).toISOString();
      let n = 0;
      let okFeeds = 0;
      for (const f of config.news.feeds || []) {
        const r = await http(f.url, { timeout: 20000, retries: 1 });
        if (!r.ok) {
          runErrors.push(`Feed ${f.name}: ${r.error}`);
          continue;
        }
        okFeeds++;
        for (const it of parseFeed(r.text)) {
          if (!it.date || it.date < since) continue;
          const text = `${it.title} ${it.summary}`;
          const hit = trackedRe.find(({ re }) => re && re.test(text));
          if (hit) {
            const type = classifyTitle(text) || 'press';
            addEvent(type, hit.p.id, 'news:' + it.link, it.title, { name: f.name, url: it.link }, { origin: 'press', date: it.date, title: `${hit.p.name} en ${f.name}` });
            n++;
          } else if (discRe.test(text)) {
            n++;
            upsert({
              key: 'news:' + sha1(it.link).slice(0, 14), name: it.title, source: 'news', sourceName: f.name, url: it.link, baseline: false,
              evidence: it.summary || it.title, guessCategory: guessCategory(text),
              warnings: ['Titular de prensa: confirma la información en el sitio oficial del proyecto antes de actuar.'],
              extra: { published: it.date.slice(0, 10) },
            });
          }
        }
      }
      if (!okFeeds) throw new Error('Ningún feed respondió');
      return n;
    });
  }

  // ---------- 7. Proyectos sin actividad ----------
  for (const p of projects) {
    const s = signals[p.id];
    const dates = [s.github?.pushedAt, s.feed?.latestDate, p.lastOfficialUpdate].filter(Boolean).sort();
    const last = dates[dates.length - 1];
    if (last && daysBetween(last, nowIso()) > (T.staleDays ?? 180)) {
      addEvent('stale', p.id, 'stale:' + last.slice(0, 10), `Sin actividad pública detectada desde ${last.slice(0, 10)} (repositorio, blog o anuncios).`, null, { verified: true });
    }
  }

  // ---------- Guardar ----------
  const anyOk = sourceRuns.some((s) => s.ok);
  const finishedAt = nowIso();
  const runEntry = {
    startedAt, finishedAt, trigger: TRIGGER, ok: anyOk && sourceRuns.every((s) => s.ok),
    newCandidates: [...candidates.values()].filter((c) => c.firstSeen === nowStr && !c.baseline).length,
    newEvents: newEvents.length, sources: sourceRuns, errors: runErrors.slice(0, 50),
  };
  writeJson(FILES.runs, { runs: [runEntry, ...prevRuns.runs].slice(0, T.maxRuns ?? 52) });

  if (!anyOk) {
    console.error('Todas las fuentes fallaron; se conservan los datos anteriores.');
    process.exit(2);
  }

  const retention = T.candidateRetentionDays ?? 120;
  const keptCandidates = [...candidates.values()]
    .filter((c) => daysBetween(c.lastSeen, nowStr) <= retention)
    .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.name.localeCompare(b.name));

  writeJson(FILES.radar, {
    version: 1, generatedAt: finishedAt,
    run: { startedAt, finishedAt, ok: runEntry.ok, sources: sourceRuns, trigger: TRIGGER },
    projects: signals,
  });
  writeJson(FILES.discoveries, {
    generatedAt: finishedAt,
    baselineAt: prevDisc.baselineAt || (sourceRuns.find((s) => s.id === 'coingecko-categories' && s.ok) ? finishedAt : null),
    lastRunAt: nowStr,
    candidates: keptCandidates,
  });
  const allEvents = [...newEvents, ...prevEvents.events].sort((a, b) => b.date.localeCompare(a.date)).slice(0, T.maxEvents ?? 600);
  writeJson(FILES.events, { events: allEvents });

  log(`Listo: ${newEvents.length} eventos nuevos, ${runEntry.newCandidates} candidatos nuevos, ${runErrors.length} avisos.`);
  await notifyTelegram(newEvents, runEntry, config);
}

// Notificación opcional. Sin las dos variables no hace nada.
async function notifyTelegram(events, run, config) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  // Las menciones de prensa sin clasificar no se notifican.
  const tg = config.telegram || {};
  const envTypes = (process.env.TELEGRAM_ALERT_TYPES || '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowed = envTypes.length ? envTypes : Array.isArray(tg.types) && tg.types.length ? tg.types : null; // null = todos menos prensa
  const important = events
    .filter((e) => (allowed ? allowed.includes(e.type) : e.type !== 'press'))
    .filter((e) => tg.onlyVerified !== true || e.verified)
    .slice(0, 15);
  if (!important.length && !run.newCandidates) return;
  const lines = [
    '🛰 Crypto Opportunity Radar',
    `${run.newEvents} eventos nuevos · ${run.newCandidates} candidatos nuevos`,
    ...important.map((e) => `• ${e.title}${e.verified ? '' : ' (sin verificar)'}${e.change ? `
   ${e.change.field}: ${e.change.before ?? '—'} → ${e.change.after ?? '—'}` : ''}${e.source?.url ? `
   ${e.source.url}` : ''}`),
  ];
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: lines.join('\n').slice(0, 4000), disable_web_page_preview: true }),
    });
    log('Notificación enviada a Telegram.');
  } catch (e) {
    log('No se pudo notificar por Telegram: ' + e.message);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
