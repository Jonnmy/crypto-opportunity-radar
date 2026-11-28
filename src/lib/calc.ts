// Calculadora de costes y recompensas. Nunca convierte puntos ni airdrops en dinero.

export type RewardKind = 'confirmed' | 'historical' | 'estimate' | 'points' | 'airdrop';

export interface CalcInput {
  hoursPerDay: number;
  watts: number;
  kwhPrice: number;
  extraMonthly: number; // otros gastos mensuales (servidor, internet extra…), en la misma moneda
  days: number;
  rewardKind: RewardKind;
  rewardPerDay: number | null; // cantidad de token, USD o puntos por día
  rewardUnit: 'token' | 'usd' | 'points';
  tokenPrice: number | null; // en la moneda de cálculo
}

export interface CalcOutput {
  kwhDay: number;
  kwhMonth: number;
  costDay: number;
  costMonth: number;
  costPeriod: number;
  rewardDay: number | null;
  rewardPeriod: number | null;
  profitPeriod: number | null;
  breakEvenTokenPrice: number | null;
  reliable: boolean;
  notes: string[];
}

const fin = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function calculate(i: CalcInput): CalcOutput {
  const hours = Math.min(24, fin(i.hoursPerDay));
  const kwhDay = (fin(i.watts) * hours) / 1000;
  const kwhMonth = kwhDay * 30;
  const costDay = kwhDay * fin(i.kwhPrice) + fin(i.extraMonthly) / 30;
  const costMonth = costDay * 30;
  const days = Math.max(1, Math.round(fin(i.days)) || 1);
  const costPeriod = costDay * days;
  const notes: string[] = [];

  let rewardDay: number | null = null;
  if (i.rewardKind === 'points' || i.rewardUnit === 'points') {
    notes.push('Los puntos no tienen valor monetario confirmado: no se convierten a dinero.');
  } else if (i.rewardKind === 'airdrop') {
    notes.push('Un posible airdrop futuro no es una recompensa: no se puede calcular una rentabilidad fiable.');
  } else if (i.rewardPerDay === null || !Number.isFinite(i.rewardPerDay)) {
    notes.push('Sin una recompensa diaria conocida no se puede estimar el resultado.');
  } else if (i.rewardUnit === 'usd') {
    rewardDay = Math.max(0, i.rewardPerDay);
  } else if (i.tokenPrice === null || !Number.isFinite(i.tokenPrice) || i.tokenPrice <= 0) {
    notes.push('Falta el precio del token: no se puede convertir la recompensa a dinero.');
  } else {
    rewardDay = Math.max(0, i.rewardPerDay) * i.tokenPrice;
  }

  if (i.rewardKind === 'estimate') notes.push('Es una estimación tuya o de terceros, no un pago confirmado.');
  if (i.rewardKind === 'historical') notes.push('Basado en pagos pasados: el futuro puede ser distinto.');
  if (i.rewardUnit === 'token' && rewardDay !== null) notes.push('El precio del token cambia: el resultado varía con el mercado.');

  const rewardPeriod = rewardDay === null ? null : rewardDay * days;
  const profitPeriod = rewardPeriod === null ? null : rewardPeriod - costPeriod;
  const breakEvenTokenPrice =
    i.rewardUnit === 'token' && i.rewardPerDay && i.rewardPerDay > 0 && (i.rewardKind === 'confirmed' || i.rewardKind === 'historical' || i.rewardKind === 'estimate')
      ? costDay / i.rewardPerDay
      : null;
  const reliable = rewardDay !== null && i.rewardKind === 'confirmed';
  return { kwhDay, kwhMonth, costDay, costMonth, costPeriod, rewardDay, rewardPeriod, profitPeriod, breakEvenTokenPrice, reliable, notes };
}

/** Ingresos mensuales a partir de tarifas publicadas (por ejemplo, USD por TB-mes). */
export function ratesMonthly(rates: { value: number; per: string }[], quantities: number[]): number {
  return rates.reduce((acc, r, idx) => acc + r.value * fin(quantities[idx] ?? 0), 0);
}
