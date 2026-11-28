// Clasificación derivada de los datos curados (no se inventa nada: todo sale de campos con fuente).
import type { Project } from './types';

/** Las 6 fases pedidas: de «confirmado y activo» a «información insuficiente». */
export type Lifecycle = 'active' | 'testnet' | 'points' | 'announced' | 'closed' | 'insufficient';

export const LIFECYCLE: Record<Lifecycle, { label: string; tone: 'green' | 'violet' | 'amber' | 'blue' | 'red' | 'muted'; help: string }> = {
  active: { label: 'Confirmado y activo', tone: 'green', help: 'Opera hoy (mainnet, recompensas o token) según fuentes oficiales.' },
  testnet: { label: 'En testnet', tone: 'violet', help: 'Red de pruebas abierta; las recompensas, si existen, no están garantizadas.' },
  points: { label: 'Fase de puntos', tone: 'amber', help: 'Acumula puntos sin valor monetario confirmado.' },
  announced: { label: 'Anunciado, no operativo', tone: 'blue', help: 'Lista de espera o lanzamiento futuro: todavía no se puede participar.' },
  closed: { label: 'Inactivo o cerrado', tone: 'red', help: 'Pausado, finalizado o descontinuado.' },
  insufficient: { label: 'Información insuficiente', tone: 'muted', help: 'No hay datos públicos para ubicarlo con certeza.' },
};

export const LIFECYCLE_ORDER: Lifecycle[] = ['active', 'testnet', 'points', 'announced', 'closed', 'insufficient'];

export function lifecycleOf(p: Project): Lifecycle {
  const s = new Set(p.status);
  if (s.has('suspended') || s.has('inactive') || s.has('discontinued') || s.has('ended')) return 'closed';
  if (s.has('mainnet') || s.has('rewards') || s.has('token')) return 'active';
  if (s.has('testnet')) return 'testnet';
  if (s.has('points')) return 'points';
  if (s.has('upcoming') || s.has('waitlist')) return 'announced';
  return 'insufficient';
}

/** A–D del pedido: ingresos verificables, tokens, solo puntos, airdrop potencial. */
export type RewardClass = 'verified-income' | 'tokens' | 'points-only' | 'airdrop' | 'unknown';

export const REWARD_CLASS: Record<RewardClass, { label: string; short: string; tone: 'green' | 'blue' | 'amber' | 'red' | 'muted'; help: string }> = {
  'verified-income': { label: 'Ingresos verificables', short: 'Paga (verificable)', tone: 'green', help: 'Pagos documentados con tarifas o datos reales publicados.' },
  tokens: { label: 'Entrega tokens', short: 'Tokens', tone: 'blue', help: 'Recompensa en tokens; su valor depende del mercado.' },
  'points-only': { label: 'Solo puntos', short: 'Puntos', tone: 'amber', help: 'Los puntos no tienen valor monetario confirmado.' },
  airdrop: { label: 'Airdrop potencial', short: 'Airdrop', tone: 'red', help: 'Posible recompensa futura sin valor confirmado.' },
  unknown: { label: 'Sin información', short: 'Sin datos', tone: 'muted', help: 'No hay información pública sobre recompensas.' },
};

export function rewardClassOf(p: Project): RewardClass {
  const r = p.rewards;
  if (r.tier === 'points') return 'points-only';
  if (r.tier === 'speculative') return 'airdrop';
  if (r.tier === 'unknown') return 'unknown';
  if (r.tier === 'confirmed' && (r.rates.length > 0 || r.realData)) return 'verified-income';
  return 'tokens';
}

export type Investment = 'none' | 'small' | 'large' | 'unknown';

/** ¿Hay que invertir dinero para empezar? Incluye staking obligatorio, licencias y hardware dedicado. */
export function investmentOf(p: Project): Investment {
  const pa = p.participation;
  if (pa.upfront === 'large' || pa.upfront === 'license' || pa.staking === 'required') return 'large';
  if (pa.methods.length === 1 && pa.methods[0] === 'hardware') return 'large';
  if (pa.upfront === 'small') return 'small';
  if (pa.upfront === 'none') return 'none';
  return 'unknown';
}

export const INVESTMENT_LABEL: Record<Investment, string> = {
  none: 'Sin inversión inicial', small: 'Inversión pequeña', large: 'Inversión o colateral importante', unknown: 'Sin información',
};

export const needsHardwarePurchase = (p: Project): boolean =>
  (p.participation.methods.length === 1 && p.participation.methods[0] === 'hardware') || p.participation.consumerPc === 'no';
