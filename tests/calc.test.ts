import { describe, expect, it } from 'vitest';
import { calculate, ratesMonthly, type CalcInput } from '../src/lib/calc';

const base: CalcInput = { hoursPerDay: 24, watts: 100, kwhPrice: 0.2, extraMonthly: 0, days: 30, rewardKind: 'confirmed', rewardPerDay: 10, rewardUnit: 'token', tokenPrice: 0.05 };

describe('calculadora', () => {
  it('calcula energía y costo', () => {
    const o = calculate(base);
    expect(o.kwhDay).toBeCloseTo(2.4);
    expect(o.costDay).toBeCloseTo(0.48);
    expect(o.costPeriod).toBeCloseTo(14.4);
  });
  it('convierte tokens con precio y calcula neto y punto de equilibrio', () => {
    const o = calculate(base);
    expect(o.rewardDay).toBeCloseTo(0.5);
    expect(o.profitPeriod).toBeCloseTo(15 - 14.4);
    expect(o.breakEvenTokenPrice).toBeCloseTo(0.048);
    expect(o.reliable).toBe(true);
  });
  it('nunca convierte puntos en dinero', () => {
    const o = calculate({ ...base, rewardKind: 'points', rewardUnit: 'points', tokenPrice: 1 });
    expect(o.rewardDay).toBeNull();
    expect(o.profitPeriod).toBeNull();
    expect(o.breakEvenTokenPrice).toBeNull();
    expect(o.notes.join(' ')).toMatch(/puntos/i);
  });
  it('nunca valora un posible airdrop', () => {
    const o = calculate({ ...base, rewardKind: 'airdrop' });
    expect(o.rewardPeriod).toBeNull();
    expect(o.reliable).toBe(false);
  });
  it('sin precio de token no inventa un resultado', () => {
    expect(calculate({ ...base, tokenPrice: null }).profitPeriod).toBeNull();
  });
  it('las estimaciones no son fiables', () => {
    const o = calculate({ ...base, rewardKind: 'estimate', rewardUnit: 'usd', rewardPerDay: 1 });
    expect(o.rewardDay).toBe(1);
    expect(o.reliable).toBe(false);
  });
  it('limita horas y valores negativos', () => {
    expect(calculate({ ...base, watts: -5 }).kwhDay).toBe(0);
    expect(calculate({ ...base, hoursPerDay: 48 }).kwhDay).toBeCloseTo(2.4);
  });
  it('suma tarifas publicadas', () => {
    expect(ratesMonthly([{ value: 1.35, per: 'TB-mes' }, { value: 1, per: 'TB' }], [2, 0.5])).toBeCloseTo(3.2);
  });
});
