import { describe, expect, it } from 'vitest';
import { scoreProject, verdict, insights } from '../src/lib/scoring';
import data from '../data/projects.json';
import type { CuratedData, Project } from '../src/lib/types';

const projects = (data as unknown as CuratedData).projects;
const NOW = Date.parse('2026-11-25T00:00:00Z');

describe('puntuación', () => {
  it('usa los pesos pedidos (20/15/15/15/10/10/10/5)', () => {
    const s = scoreProject(projects[0], null, NOW);
    expect(s.criteria.reduce((a, c) => a + c.max, 0)).toBe(100);
    expect(s.criteria.map((c) => c.max).sort((a, b) => b - a)).toEqual([20, 15, 15, 15, 10, 10, 10, 5]);
  });
  it('todas las fichas dan un total entre 0 y 100 con confianza', () => {
    for (const p of projects) {
      const s = scoreProject(p, null, NOW);
      expect(s.total).toBeGreaterThanOrEqual(0);
      expect(s.total).toBeLessThanOrEqual(100);
      for (const c of s.criteria) expect(c.points).toBeLessThanOrEqual(c.max + 1e-9);
      expect(['alto', 'medio', 'bajo']).toContain(s.confidence);
    }
  });
  it('desconocer datos baja la puntuación y sube la incertidumbre', () => {
    const p = projects.find((x) => x.rewards.tier === 'confirmed')!;
    const blank: Project = {
      ...p,
      evidence: { ...p.evidence, team: null, openSource: null, audits: null, docsQuality: null, utility: null },
      rewards: { ...p.rewards, tier: 'unknown', confirmed: null, howCalculated: null, distribution: null, withdrawal: null },
      participation: { ...p.participation, free: null, alwaysOn: null, internet: null, upfront: 'unknown', staking: 'unknown', gpu: 'unknown', consumerPc: 'unknown', os: { windows: 'unknown', linux: 'unknown', macos: 'unknown' } },
    };
    const a = scoreProject(p, null, NOW);
    const b = scoreProject(blank, null, NOW);
    expect(b.unknownRatio).toBeGreaterThan(a.unknownRatio);
    expect(b.total).toBeLessThan(a.total);
  });
  it('un proyecto suspendido se descarta por ahora', () => {
    const p = projects.find((x) => x.status.includes('suspended'))!;
    expect(verdict(p, scoreProject(p, null, NOW)).kind).toBe('descartar');
  });
  it('un dominio de token distinto del oficial genera un riesgo', () => {
    const r = insights(projects[0], {
      site: null, github: null, watch: [], feed: null,
      market: { id: 'x', symbol: 'X', name: 'X', image: null, priceUsd: 1, marketCap: null, rank: null, change7d: null, homepage: 'https://otro.example', homepageMatch: false, checkedAt: '' },
    }, NOW);
    expect(r.risks.some((x) => /dominio distinto/.test(x.text))).toBe(true);
  });
});
