import { describe, expect, it } from 'vitest';
import { checkCompat, gpuMatchesModel } from '../src/lib/compat';
import { defaultPc } from '../src/lib/store';
import data from '../data/projects.json';
import type { CuratedData, PcSpecs } from '../src/lib/types';

const projects = (data as unknown as CuratedData).projects;
const get = (id: string) => projects.find((p) => p.id === id)!;
const pc = (o: Partial<PcSpecs>): PcSpecs => ({ ...defaultPc(), ...o });
const gamer = pc({ os: 'windows', cores: 8, threads: 16, ramGB: 32, gpuVendor: 'nvidia', gpu: 'RTX 3060 Ti', vramGB: 8, diskFreeGB: 1000, storageType: 'nvme', uploadMbps: 100, downloadMbps: 500 });

describe('compatibilidad', () => {
  it('reconoce modelos de GPU de la lista oficial', () => {
    expect(gpuMatchesModel('NVIDIA GeForce RTX 3060 Ti', 'RTX 3060')).toBe(true);
    expect(gpuMatchesModel('RTX 4090', 'RTX 4080')).toBe(false);
    expect(gpuMatchesModel('', 'RTX 3060')).toBe(false);
  });
  it('sin GPU, un proyecto de GPU requiere hardware adicional', () => {
    expect(checkCompat(get('io-net'), pc({ os: 'windows', gpuVendor: 'none' })).result).toBe('hardware');
  });
  it('fabricante no admitido → no compatible', () => {
    expect(checkCompat(get('io-net'), pc({ os: 'windows', gpuVendor: 'amd', gpu: 'RX 7900 XTX' })).result).toBe('no');
  });
  it('una GPU de la lista oficial pasa la comprobación', () => {
    const r = checkCompat(get('io-net'), gamer);
    expect(['compatible', 'limited']).toContain(r.result);
    expect(r.checks.find((c) => c.label === 'GPU')?.status).toBe('ok');
  });
  it('sin sistema operativo → información insuficiente', () => {
    expect(checkCompat(get('grass'), pc({})).result).toBe('insufficient');
  });
  it('produce un resultado válido para todos los proyectos', () => {
    for (const p of projects) {
      const r = checkCompat(p, gamer);
      expect(['compatible', 'limited', 'hardware', 'no', 'insufficient']).toContain(r.result);
      expect(r.summary.length).toBeGreaterThan(0);
    }
  });
});
