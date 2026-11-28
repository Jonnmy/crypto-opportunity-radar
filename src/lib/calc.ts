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
  upfront?: number; // inversión inicial (hardware, licencia, colateral)
  feePct?: number; // comisión sobre la recompensa (%)
  withdrawalFee?: number; // costo fijo por retiro
  withdrawalsPerMonth?: number;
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
  feesPeriod: number;
  netDay: number | null;
  paybackDays: number | null;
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
  const feesPeriod = rewardPeriod === null ? 0 : (rewardPeriod * Math.min(100, fin(i.feePct ?? 0))) / 100 + (fin(i.withdrawalFee ?? 0) * fin(i.withdrawalsPerMonth ?? 0) * days) / 30;
  const profitPeriod = rewardPeriod === null ? null : rewardPeriod - feesPeriod - costPeriod;
  const netDay = profitPeriod === null ? null : profitPeriod / days;
  const upfront = fin(i.upfront ?? 0);
  const paybackDays = netDay !== null && upfront > 0 && netDay > 0 ? Math.ceil(upfront / netDay) : null;
  if (upfront > 0 && netDay !== null && netDay <= 0) notes.push('Con estos datos la inversión inicial no se recupera: el resultado neto diario no es positivo.');
  if (upfront > 0 && netDay === null) notes.push('Sin recompensa con valor monetario no se puede calcular el periodo de recuperación.');
  const breakEvenTokenPrice =
    i.rewardUnit === 'token' && i.rewardPerDay && i.rewardPerDay > 0 && (i.rewardKind === 'confirmed' || i.rewardKind === 'historical' || i.rewardKind === 'estimate')
      ? costDay / i.rewardPerDay
      : null;
  const reliable = rewardDay !== null && i.rewardKind === 'confirmed';
  return { kwhDay, kwhMonth, costDay, costMonth, costPeriod, rewardDay, rewardPeriod, profitPeriod, feesPeriod, netDay, paybackDays, breakEvenTokenPrice, reliable, notes };
}

/** Ingresos mensuales a partir de tarifas publicadas (por ejemplo, USD por TB-mes). */
export function ratesMonthly(rates: { value: number; per: string }[], quantities: number[]): number {
  return rates.reduce((acc, r, idx) => acc + r.value * fin(quantities[idx] ?? 0), 0);
}

export type Money = 'USD' | 'DOP';

/** Convierte entre USD y RD$ con la tasa que indica el usuario (RD$ por 1 USD). Sin tasa válida devuelve null: no se inventa. */
export function convertMoney(amount: number, from: Money, to: Money, dopPerUsd: number | null): number | null {
  if (from === to) return amount;
  if (!dopPerUsd || !Number.isFinite(dopPerUsd) || dopPerUsd <= 0) return null;
  return from === 'USD' ? amount * dopPerUsd : amount / dopPerUsd;
}

/** La clasificación A–D de la calculadora a partir del tipo de recompensa. */
export function calcMode(kind: RewardKind): 'A' | 'B' | 'C' | 'D' {
  return kind === 'confirmed' || kind === 'historical' ? 'A' : kind === 'estimate' ? 'B' : kind === 'points' ? 'C' : 'D';
}
