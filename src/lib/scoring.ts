// Puntuación 0–100 con criterios transparentes. Solo usa datos verificables (fichas curadas y señales
// automáticas). Un dato desconocido suma poco y además baja la confianza. No predice rentabilidad.
import type { Project, ProjectSignals } from './types';
import { daysAgo } from './format';

export interface Criterion {
  key: string;
  label: string;
  max: number;
  points: number;
  reasons: string[];
  unknown: number;
  inputs: number;
}

export interface ScoreResult {
  total: number;
  criteria: Criterion[];
  confidence: 'alto' | 'medio' | 'bajo';
  unknownRatio: number;
  confidenceNote: string;
}

// Banderas que afectan a la legitimidad (las demás son riesgos de participar, no de legitimidad).
const LEGIT_FLAGS = new Set(['pivot', 'unverified-claims', 'proxy-resale', 'secondary-license', 'supply-chain-incident', 'no-docs', 'opaque-rewards']);
const DEAD = new Set(['suspended', 'inactive', 'discontinued', 'ended']);

export function lastActivity(p: Project, s?: ProjectSignals | null): string | null {
  const dates = [s?.github?.pushedAt, s?.feed?.latestDate, p.lastOfficialUpdate, ...p.history.filter((h) => h.type !== 'stale').map((h) => h.date)]
    .filter((d): d is string => !!d)
    .map((d) => (d.length === 10 ? d + 'T12:00:00Z' : d))
    .sort();
  return dates.length ? dates[dates.length - 1] : null;
}

const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v * 10) / 10));

export function scoreProject(p: Project, s?: ProjectSignals | null, now = Date.now()): ScoreResult {
  const C: Criterion[] = [];
  const mk = (key: string, label: string, max: number) => {
    const c: Criterion = { key, label, max, points: 0, reasons: [], unknown: 0, inputs: 0 };
    C.push(c);
    return c;
  };

  // 1. Legitimidad y transparencia (20)
  {
    const c = mk('legit', 'Legitimidad y transparencia', 20);
    const ev = p.evidence;
    c.inputs += 6;
    if (ev.team === 'yes') { c.points += 6; c.reasons.push('Equipo o entidad responsable identificados'); }
    else if (ev.team === 'partial') { c.points += 4; c.reasons.push('Entidad legal nombrada, equipo poco detallado'); }
    else if (ev.team === 'no') c.reasons.push('Equipo anónimo');
    else { c.points += 1; c.unknown++; c.reasons.push('Sin información del equipo'); }
    if (ev.openSource === true) { c.points += 4; c.reasons.push('Código abierto'); }
    else if (ev.openSource === false) { c.points += 1; c.reasons.push('Código cerrado'); }
    else { c.points += 1; c.unknown++; c.reasons.push('No consta si el código es abierto'); }
    if (ev.audits === true) { c.points += 3; c.reasons.push('Auditorías publicadas'); }
    else if (ev.audits === null) { c.unknown++; c.reasons.push('No se encontraron auditorías'); }
    if (p.token.coingeckoId) {
      if (s?.market?.homepageMatch === true) { c.points += 3; c.reasons.push('Token en mercado enlazado al dominio oficial'); }
      else if (s?.market?.homepageMatch === false) c.reasons.push('La ficha de mercado enlaza a otro dominio');
      else { c.points += 1; c.unknown++; c.reasons.push('Token sin verificar contra el dominio oficial'); }
    } else c.points += 1;
    if (s?.site) {
      if (s.site.ok || s.site.blocked) c.points += 2;
      else c.reasons.push(`Sitio oficial sin respuesta (${s.site.error ?? 'error'})`);
    } else { c.points += 1; c.unknown++; }
    if (p.links.docs) c.points += 2; else c.reasons.push('Sin documentación oficial accesible');
    const penalties = p.security.flags.filter((f) => LEGIT_FLAGS.has(f.code));
    for (const f of penalties) {
      c.points -= f.level === 'high' ? 4 : f.level === 'medium' ? 2 : 1;
      c.reasons.push(`Penalización: ${f.text.split('.')[0]}`);
    }
    c.points = clamp(c.points, c.max);
  }

  // 2. Actividad y desarrollo (15)
  {
    const c = mk('activity', 'Actividad y desarrollo', 15);
    c.inputs += 2;
    const last = lastActivity(p, s);
    const age = daysAgo(last, now);
    if (age === null) { c.points = 5; c.unknown += 2; c.reasons.push('Sin fechas de actividad verificables'); }
    else {
      c.points = age <= 30 ? 15 : age <= 90 ? 12 : age <= 180 ? 8 : age <= 365 ? 4 : 1;
      c.reasons.push(`Última actividad pública: hace ${age} días`);
      if (!s?.github?.pushedAt) { c.unknown++; c.reasons.push('Sin repositorio público monitorizado'); }
    }
    if (s?.github?.archived) { c.points = Math.min(c.points, 2); c.reasons.push('Repositorio archivado'); }
    if (p.status.some((x) => DEAD.has(x))) { c.points = Math.min(c.points, 4); c.reasons.push('Programa en pausa, finalizado o inactivo'); }
    c.points = clamp(c.points, c.max);
  }

  // 3. Claridad del modelo de recompensas (15)
  {
    const c = mk('rewards', 'Claridad de recompensas', 15);
    const r = p.rewards;
    c.inputs += 4;
    const tierPts = { confirmed: 8, historical: 6, estimate: 5, points: 3, speculative: 1, unknown: 0 }[r.tier];
    c.points += tierPts;
    if (r.tier === 'unknown') { c.unknown++; c.reasons.push('No hay información pública sobre recompensas'); }
    else c.reasons.push({ confirmed: 'Pagos confirmados', historical: 'Pagos documentados en el pasado', estimate: 'Solo estimaciones', points: 'Puntos sin valor confirmado', speculative: 'Recompensa futura o por sorteo' }[r.tier]);
    if (r.howCalculated) { c.points += 3; c.reasons.push('Explica cómo se calcula'); } else { c.unknown++; c.reasons.push('No explica cómo se calcula'); }
    if (r.distribution) c.points += 2; else { c.unknown++; c.reasons.push('Sin calendario de pago'); }
    if (r.rates.length) { c.points += 2; c.reasons.push('Tarifas publicadas'); }
    else if (r.withdrawal) c.points += 1;
    else c.unknown++;
    c.points = clamp(c.points, c.max);
  }

  // 4. Facilidad de participación (15)
  {
    const c = mk('ease', 'Facilidad de participación', 15);
    const pa = p.participation;
    c.inputs += 2;
    const methodPts: Record<string, number> = { 'desktop-app': 9, extension: 9, mobile: 6, docker: 6, cli: 4, server: 2, hardware: 2 };
    const best = Math.max(0, ...pa.methods.map((m) => methodPts[m] ?? 0));
    c.points += best;
    const bestMethod = pa.methods.find((m) => methodPts[m] === best);
    if (bestMethod) c.reasons.push({ 'desktop-app': 'App de escritorio', extension: 'Extensión de navegador', mobile: 'App móvil', docker: 'Requiere Docker', cli: 'Línea de comandos', server: 'Servidor Linux', hardware: 'Hardware dedicado' }[bestMethod]);
    const win = { yes: 4, wsl: 2, vm: 1, no: 0, unknown: 1 }[pa.os.windows];
    c.points += win;
    if (pa.os.windows === 'unknown') c.unknown++;
    if (pa.os.windows === 'no') c.reasons.push('Sin soporte para Windows');
    if (pa.approval) { c.points -= 3; c.reasons.push('Requiere aprobación o lista de espera'); }
    if (pa.upfront === 'license') { c.points -= 3; c.reasons.push('Requiere licencia'); }
    if (pa.steps.length >= 3) c.points += 2;
    c.points = clamp(c.points, c.max);
  }

  // 5. Compatibilidad con hardware convencional (10)
  {
    const c = mk('hardware', 'Hardware convencional', 10);
    c.inputs += 1;
    const v = p.participation.consumerPc;
    c.points = { yes: 10, limited: 5, no: 1, unknown: 3 }[v];
    if (v === 'unknown') c.unknown++;
    c.reasons.push({ yes: 'Funciona en una PC normal', limited: 'Una PC normal sirve solo con limitaciones', no: 'Exige hardware de servidor', unknown: 'Sin información de requisitos' }[v]);
    if (p.participation.gpu === 'required') c.reasons.push('Necesita GPU');
  }

  // 6. Utilidad potencial (10) — valoración del revisor, justificada en la ficha
  {
    const c = mk('utility', 'Utilidad del proyecto', 10);
    c.inputs += 1;
    if (p.evidence.utility === null) { c.points = 4; c.unknown++; c.reasons.push('Sin valoración'); }
    else { c.points = p.evidence.utility; c.reasons.push(p.evidence.utilityNote); }
  }

  // 7. Costos operativos (10)
  {
    const c = mk('costs', 'Costos operativos', 10);
    const pa = p.participation;
    c.inputs += 2;
    const up = { none: 5, small: 3, license: 0, large: 0, unknown: 2 }[pa.upfront];
    c.points += up;
    if (pa.upfront === 'unknown') c.unknown++;
    c.reasons.push({ none: 'Sin inversión inicial', small: 'Inversión inicial pequeña', license: 'Licencia de pago', large: 'Inversión o garantía elevada', unknown: 'Inversión inicial desconocida' }[pa.upfront]);
    const st = { none: 3, optional: 2, required: 0, unknown: 1 }[pa.staking];
    c.points += st;
    if (pa.staking === 'unknown') c.unknown++;
    if (pa.staking === 'required') c.reasons.push('Staking o colateral obligatorio');
    if (pa.gpu !== 'required' && pa.consumerPc !== 'no') { c.points += 2; c.reasons.push('Consumo eléctrico moderado'); }
    else c.reasons.push('Consumo eléctrico alto (GPU o servidor)');
    c.points = clamp(c.points, c.max);
  }

  // 8. Calidad de documentación (5)
  {
    const c = mk('docs', 'Documentación', 5);
    c.inputs += 1;
    if (p.evidence.docsQuality === null) { c.points = 1; c.unknown++; c.reasons.push('Sin valoración'); }
    else { c.points = p.evidence.docsQuality; c.reasons.push(['Inexistente', 'Muy pobre', 'Básica', 'Correcta', 'Buena', 'Excelente'][Math.round(p.evidence.docsQuality)]); }
    if (p.discrepancies.length) c.reasons.push(`${p.discrepancies.length} contradicción(es) entre fuentes`);
  }

  const total = Math.round(C.reduce((a, c) => a + c.points, 0));
  const inputs = C.reduce((a, c) => a + c.inputs, 0);
  const unknown = C.reduce((a, c) => a + c.unknown, 0);
  const unknownRatio = inputs ? unknown / inputs : 1;
  let level = unknownRatio <= 0.15 ? 2 : unknownRatio <= 0.35 ? 1 : 0;
  const notes: string[] = [`${unknown} de ${inputs} datos sin información pública`];
  const reviewAge = daysAgo(p.reviewedAt, now) ?? 999;
  if (reviewAge > 90) { level = Math.max(0, level - 1); notes.push(`ficha revisada hace ${reviewAge} días`); }
  const ss = sourceStats(p, now);
  if (ss.primary < 2) { level = Math.max(0, level - 1); notes.push(`solo ${ss.primary} fuente(s) oficial(es)`); }
  if (ss.newestDays !== null && ss.newestDays > 120) { level = Math.max(0, level - 1); notes.push(`la fuente más reciente se consultó hace ${ss.newestDays} días`); }
  if (p.discrepancies.length >= 2) { level = Math.max(0, level - 1); notes.push('varias contradicciones entre fuentes'); }
  return { total, criteria: C, confidence: (['bajo', 'medio', 'alto'] as const)[level], unknownRatio, confidenceNote: notes.join(' · ') };
}

export interface SourceStats {
  total: number;
  primary: number; // oficiales, documentación o repositorio del proyecto
  secondary: number; // mercado, prensa y otras
  oldestDays: number | null;
  newestDays: number | null;
}

/** Calidad y antigüedad de las fuentes de una ficha. */
export function sourceStats(p: Project, now = Date.now()): SourceStats {
  const ages = p.sources.map((s) => daysAgo(s.consulted, now)).filter((d): d is number => d !== null);
  const primary = p.sources.filter((s) => s.kind === 'official' || s.kind === 'docs' || s.kind === 'github').length;
  return { total: p.sources.length, primary, secondary: p.sources.length - primary, oldestDays: ages.length ? Math.max(...ages) : null, newestDays: ages.length ? Math.min(...ages) : null };
}

export interface Verdict {
  kind: 'investigar' | 'vigilar' | 'descartar';
  label: string;
  reasons: string[];
}

export function verdict(p: Project, score: ScoreResult): Verdict {
  const reasons: string[] = [];
  const high = p.security.flags.filter((f) => f.level === 'high');
  if (p.status.some((x) => DEAD.has(x))) {
    reasons.push('El programa está en pausa, finalizado o inactivo.');
    return { kind: 'descartar', label: 'Descartar por ahora', reasons };
  }
  if (high.length >= 2) {
    reasons.push(`${high.length} riesgos altos: ${high.map((f) => f.text.split('.')[0].toLowerCase()).join('; ')}.`);
    return { kind: 'descartar', label: 'Descartar o extremar precaución', reasons };
  }
  if (score.total >= 62 && score.confidence !== 'bajo') {
    reasons.push(`Puntuación ${score.total}/100 con confianza ${score.confidence}.`);
    if (p.rewards.tier === 'confirmed') reasons.push('Paga hoy y lo documenta.');
    if (p.participation.os.windows === 'yes') reasons.push('Funciona en Windows.');
    if (high.length) reasons.push(`Ojo: ${high[0].text.split('.')[0].toLowerCase()}.`);
    if (p.category === 'mining') reasons.push('La puntuación mide transparencia, no rentabilidad: calcula tu costo eléctrico antes de minar.');
    return { kind: 'investigar', label: 'Vale la pena investigar', reasons };
  }
  if (score.confidence === 'bajo') reasons.push('Falta demasiada información pública para recomendarlo.');
  if (p.rewards.tier === 'points' || p.rewards.tier === 'speculative') reasons.push('Las recompensas no tienen valor confirmado.');
  if (p.participation.os.windows === 'no') reasons.push('No funciona en Windows.');
  if (p.participation.upfront === 'large' || p.participation.upfront === 'license') reasons.push('Exige inversión importante.');
  if (!reasons.length) reasons.push(`Puntuación ${score.total}/100: seguir de cerca antes de dedicarle recursos.`);
  return { kind: 'vigilar', label: 'Vigilar', reasons };
}

/** Fortalezas, debilidades y riesgos: lo curado más lo que detectan las señales automáticas. */
export function insights(p: Project, s?: ProjectSignals | null, now = Date.now()) {
  const strengths = [...p.strengths];
  const weaknesses = [...p.weaknesses];
  const risks = p.security.flags.map((f) => ({ level: f.level, text: f.text }));
  const pushed = daysAgo(s?.github?.pushedAt, now);
  if (pushed !== null && pushed <= 30) strengths.push(`Código actualizado ${pushed === 0 ? 'hoy' : `hace ${pushed} días`}`);
  if (pushed !== null && pushed > 180) weaknesses.push(`Repositorio sin cambios desde hace ${pushed} días`);
  if (s?.site && !s.site.ok && !s.site.blocked) weaknesses.push('El sitio oficial no respondió en la última revisión');
  if (s?.market?.homepageMatch === false) risks.push({ level: 'medium', text: 'La ficha de mercado del token enlaza a un dominio distinto del oficial.' });
  if (p.participation.staking === 'required') risks.push({ level: 'medium', text: `Capital bloqueado en staking o colateral${p.participation.stakingNote ? ': ' + p.participation.stakingNote : '.'}` });
  if (p.rewards.tier === 'points' || p.rewards.tier === 'speculative') risks.push({ level: 'medium', text: 'Puede que nunca haya una recompensa económica.' });
  if (p.category === 'bandwidth' || p.alsoIn.includes('bandwidth')) {
    if (!risks.some((r) => /IP/.test(r.text))) risks.push({ level: 'low', text: 'Compartir ancho de banda expone tu IP al tráfico de terceros.' });
  }
  return { strengths, weaknesses, risks };
}
