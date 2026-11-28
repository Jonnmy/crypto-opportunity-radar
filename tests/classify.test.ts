import { describe, expect, it } from 'vitest';
import { curated } from '../src/lib/data';
import { investmentOf, lifecycleOf, rewardClassOf } from '../src/lib/classify';
import { checkLinks, rootOf } from '../src/lib/security';

const byId = (id: string) => curated.projects.find((p) => p.id === id)!;

describe('clasificación', () => {
  it('todas las fichas tienen fase, tipo de recompensa e inversión', () => {
    for (const p of curated.projects) {
      expect(lifecycleOf(p)).toBeTruthy();
      expect(rewardClassOf(p)).toBeTruthy();
      expect(investmentOf(p)).toBeTruthy();
    }
  });
  it('un proyecto de puntos nunca cuenta como ingreso verificable', () => {
    for (const p of curated.projects.filter((x) => x.rewards.tier === 'points')) expect(rewardClassOf(p)).toBe('points-only');
  });
  it('un proyecto cerrado se clasifica como cerrado', () => {
    for (const p of curated.projects.filter((x) => x.status.some((s) => ['ended', 'inactive', 'suspended', 'discontinued'].includes(s)))) {
      expect(lifecycleOf(p)).toBe('closed');
    }
  });
});

describe('seguridad de enlaces', () => {
  it('reconoce dominios registrables', () => {
    expect(rootOf('app.grass.io')).toBe('grass.io');
    expect(rootOf('foo.co.uk')).toBe('foo.co.uk');
  });
  it('marca el sitio oficial como coincidente y las redes sociales como no verificables', () => {
    const checks = checkLinks(byId('grass'));
    expect(checks.find((c) => c.key === 'website')!.verdict).toBe('official');
    for (const c of checks.filter((x) => ['x', 'discord', 'telegram'].includes(x.key))) expect(c.verdict).toBe('social');
  });
  it('una descarga fuera del dominio oficial se avisa', () => {
    const p = structuredClone(byId('grass'));
    p.links.download = 'https://free-airdrop-claim.xyz/setup.exe';
    expect(checkLinks(p).find((c) => c.key === 'download')!.verdict).toBe('risky');
  });
});
