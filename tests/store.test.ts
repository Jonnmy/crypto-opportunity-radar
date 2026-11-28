import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/lib/store';

describe('datos personales', () => {
  it('descarta campos prohibidos y valores inválidos', () => {
    const d = sanitize({
      watch: { grass: { status: 'participating', notes: 'ok' }, 'BAD ID': { status: 'x' }, io: { status: 'hack' } },
      pc: { os: 'windows', seedPhrase: 'abandon abandon', privateKey: '0xabc', ramGB: 16 },
      settings: { repo: 'javascript:alert(1)' },
      mnemonic: 'x',
    });
    expect(d.watch.grass.status).toBe('participating');
    expect(d.watch['BAD ID']).toBeUndefined();
    expect(d.watch.io.status).toBe('interested');
    expect(JSON.stringify(d)).not.toMatch(/abandon|0xabc|seed|privateKey|mnemonic/i);
    expect(d.pc?.ramGB).toBe(16);
    expect(d.settings.repo).toBe('');
  });
  it('acepta basura sin romperse', () => {
    expect(sanitize(null).watch).toEqual({});
    expect(sanitize('x').v).toBe(1);
  });
});
