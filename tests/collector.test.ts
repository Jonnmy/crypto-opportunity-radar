import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo JS del recolector sin tipos
import { classifyTitle, guessCategory, keywordRegex, eventId, looksLikeFarmingRepo } from '../scripts/lib/detect.mjs';
// @ts-expect-error módulo JS del recolector sin tipos
import { parseFeed, findFeedLinks, rootDomain, normalizeForHash } from '../scripts/lib/util.mjs';
// @ts-expect-error módulo JS del recolector sin tipos
import { validateCurated } from '../scripts/lib/validate.mjs';
import data from '../data/projects.json';
import sources from '../data/sources.json';

describe('detección de eventos', () => {
  it('clasifica titulares', () => {
    expect(classifyTitle('Acme launches incentivized testnet for GPU providers')).toBe('testnet-open');
    expect(classifyTitle('Acme TGE date announced')).toBe('token-launch');
    expect(classifyTitle('Acme mainnet is now live')).toBe('rewards-start');
    expect(classifyTitle('Acme Season 2 points program')).toBe('points-change');
    expect(classifyTitle('Acme sunsetting its node program')).toBe('campaign-closed');
    expect(classifyTitle('Acme hires a new CMO')).toBeNull();
  });
  it('adivina la categoría', () => {
    expect(guessCategory('residential proxy bandwidth sharing')).toBe('bandwidth');
    expect(guessCategory('decentralized GPU rendering')).toBe('gpu');
  });
  it('las palabras clave no coinciden dentro de otras palabras', () => {
    const re = keywordRegex(['Sia', '$SC']);
    expect(re.test('Sia hosts')).toBe(true);
    expect(re.test('Asia markets')).toBe(false);
    expect(re.test('price of $SC today')).toBe(true);
  });
  it('genera ids de evento estables (sin duplicados entre ejecuciones)', () => {
    expect(eventId('stale', 'aethir', 'x')).toBe(eventId('stale', 'aethir', 'x'));
    expect(eventId('stale', 'aethir', 'x')).not.toBe(eventId('stale', 'aethir', 'y'));
  });
  it('excluye bots de farmeo', () => {
    expect(looksLikeFarmingRepo('grass auto farming bot multi account', sources.github.excludePattern)).toBe(true);
    expect(looksLikeFarmingRepo('official storage node software', sources.github.excludePattern)).toBe(false);
  });
});

describe('utilidades del recolector', () => {
  it('lee RSS y Atom', () => {
    const rss = '<rss><channel><item><title>Hola &amp; adiós</title><link>https://a.com/1</link><pubDate>Mon, 24 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>';
    const atom = '<feed><entry><title>Entrada</title><link href="https://b.com/2"/><updated>2026-11-20T00:00:00Z</updated></entry></feed>';
    const a = parseFeed(rss);
    expect(a[0].title).toBe('Hola & adiós');
    expect(a[0].date).toBe('2026-11-24T10:00:00.000Z');
    expect(parseFeed(atom)[0].link).toBe('https://b.com/2');
  });
  it('descubre feeds anunciados en el HTML', () => {
    const html = '<link rel="alternate" type="application/rss+xml" href="/feed.xml">';
    expect(findFeedLinks(html, 'https://x.io/blog')).toEqual(['https://x.io/feed.xml']);
  });
  it('obtiene el dominio raíz', () => {
    expect(rootDomain('https://docs.storj.io/node')).toBe('storj.io');
  });
  it('ignora marcas de tiempo al calcular el hash de una página', () => {
    expect(normalizeForHash('Docs  2026-11-24T10:00:00Z  v1')).toBe(normalizeForHash('Docs 2026-11-25T11:00:00Z v1'));
  });
});

describe('datos curados', () => {
  it('pasan la validación', () => {
    expect(validateCurated(data)).toEqual([]);
  });
  it('ids y nombres únicos', () => {
    const ids = data.projects.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = data.projects.map((p) => p.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
  it('cada proyecto cita fuentes con fecha de consulta', () => {
    for (const p of data.projects) {
      expect(p.sources.length).toBeGreaterThan(0);
      for (const s of p.sources) expect(s.consulted).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
