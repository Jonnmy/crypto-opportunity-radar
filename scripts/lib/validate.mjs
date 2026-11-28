// Validación de data/projects.json. El recolector no publica nada si hay errores.

export const CATEGORIES = ['bandwidth', 'gpu', 'cpu', 'ai-data', 'storage', 'nodes', 'testnets', 'mining', 'other'];
export const STATUSES = ['upcoming', 'waitlist', 'testnet', 'mainnet', 'points', 'rewards', 'token', 'ended', 'suspended', 'inactive', 'discontinued'];
const OS = ['yes', 'no', 'wsl', 'vm', 'unknown'];
const METHODS = ['desktop-app', 'extension', 'docker', 'cli', 'server', 'hardware', 'mobile'];
const TIERS = ['confirmed', 'historical', 'estimate', 'points', 'speculative', 'unknown'];
const EVENT_TYPES = ['new-project', 'new-campaign', 'testnet-open', 'registration-open', 'rewards-start', 'token-launch', 'campaign-closed', 'requirements-change', 'points-change', 'suspicious', 'stale', 'site-down', 'site-recovered', 'security-incident', 'status-change', 'press'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isUrl = (u) => typeof u === 'string' && /^https?:\/\/[^\s]+$/.test(u);
const nullableUrl = (u) => u === null || isUrl(u);
const tri = (v) => v === true || v === false || v === null;
const numOrNull = (v) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0);

export function validateCurated(data) {
  const errors = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  if (!data || !Array.isArray(data.projects)) return ['El archivo no tiene la lista «projects».'];
  const ids = new Set();
  for (const p of data.projects) {
    const w = p?.id || '(sin id)';
    if (!/^[a-z0-9-]+$/.test(p.id || '')) err(w, 'id inválido (solo minúsculas, números y guiones)');
    if (ids.has(p.id)) err(w, 'id duplicado');
    ids.add(p.id);
    if (!p.name) err(w, 'falta name');
    if (!CATEGORIES.includes(p.category)) err(w, `categoría desconocida «${p.category}»`);
    for (const c of p.alsoIn || []) if (!CATEGORIES.includes(c)) err(w, `alsoIn desconocida «${c}»`);
    if (!Array.isArray(p.status) || !p.status.length) err(w, 'status debe ser una lista no vacía');
    for (const s of p.status || []) if (!STATUSES.includes(s)) err(w, `estado desconocido «${s}»`);
    for (const f of ['discoveredAt', 'reviewedAt']) if (!DATE.test(p[f] || '')) err(w, `${f} debe ser AAAA-MM-DD`);
    if (p.lastOfficialUpdate !== null && !DATE.test(p.lastOfficialUpdate || '')) err(w, 'lastOfficialUpdate debe ser AAAA-MM-DD o null');
    if (!isUrl(p.links?.website)) err(w, 'links.website debe ser una URL');
    for (const k of ['docs', 'github', 'x', 'discord', 'telegram', 'download']) if (!nullableUrl(p.links?.[k])) err(w, `links.${k} debe ser URL o null`);

    const sourceIds = new Set();
    if (!Array.isArray(p.sources) || !p.sources.length) err(w, 'cada proyecto necesita al menos una fuente');
    for (const s of p.sources || []) {
      if (!s.id) err(w, 'fuente sin id');
      if (sourceIds.has(s.id)) err(w, `fuente duplicada ${s.id}`);
      sourceIds.add(s.id);
      if (!isUrl(s.url)) err(w, `fuente ${s.id} con URL inválida`);
      if (!DATE.test(s.consulted || '')) err(w, `fuente ${s.id} sin fecha de consulta`);
    }
    const checkSrc = (where, list) => {
      if (!Array.isArray(list)) return err(w, `${where}.src debe ser una lista`);
      for (const id of list) if (!sourceIds.has(id)) err(w, `${where} cita la fuente inexistente «${id}»`);
    };
    checkSrc('statusSrc', p.statusSrc);

    const pa = p.participation || {};
    for (const m of pa.methods || []) if (!METHODS.includes(m)) err(w, `método desconocido «${m}»`);
    for (const o of ['windows', 'linux', 'macos']) if (!OS.includes(pa.os?.[o])) err(w, `participation.os.${o} inválido`);
    if (!['required', 'optional', 'no', 'unknown'].includes(pa.gpu)) err(w, 'participation.gpu inválido');
    if (!['yes', 'limited', 'no', 'unknown'].includes(pa.consumerPc)) err(w, 'participation.consumerPc inválido');
    if (!['none', 'small', 'large', 'license', 'unknown'].includes(pa.upfront)) err(w, 'participation.upfront inválido');
    if (!['none', 'optional', 'required', 'unknown'].includes(pa.staking)) err(w, 'participation.staking inválido');
    for (const k of ['alwaysOn', 'internet', 'free']) if (!tri(pa[k])) err(w, `participation.${k} debe ser true/false/null`);
    checkSrc('participation', pa.src);

    const r = p.requirements || {};
    for (const k of ['cpuCores', 'ramGB', 'diskGB', 'uploadMbps', 'downloadMbps', 'vramGB', 'uptimePct']) if (!numOrNull(r[k])) err(w, `requirements.${k} debe ser número o null`);
    checkSrc('requirements', r.src);

    const rw = p.rewards || {};
    if (!TIERS.includes(rw.tier)) err(w, `rewards.tier desconocido «${rw.tier}»`);
    if (!tri(rw.confirmed)) err(w, 'rewards.confirmed debe ser true/false/null');
    if (rw.tier === 'confirmed' && rw.confirmed !== true) err(w, 'tier «confirmed» exige rewards.confirmed = true');
    if ((rw.tier === 'points' || rw.tier === 'speculative') && rw.confirmed === true) err(w, 'puntos o recompensas especulativas no pueden marcarse como confirmadas');
    for (const rate of rw.rates || []) if (typeof rate.value !== 'number' || !rate.currency || !rate.per) err(w, 'tarifa publicada incompleta');
    checkSrc('rewards', rw.src);
    checkSrc('costs', p.costs?.src);

    const ev = p.evidence || {};
    if (ev.docsQuality !== null && !(ev.docsQuality >= 0 && ev.docsQuality <= 5)) err(w, 'evidence.docsQuality debe estar entre 0 y 5');
    if (ev.utility !== null && !(ev.utility >= 0 && ev.utility <= 10)) err(w, 'evidence.utility debe estar entre 0 y 10');
    checkSrc('evidence', ev.src);

    for (const f of p.security?.flags || []) {
      if (!['high', 'medium', 'low'].includes(f.level)) err(w, `bandera de seguridad con nivel inválido «${f.level}»`);
      if (f.src) checkSrc('security.flag', f.src);
    }
    for (const d of p.discrepancies || []) checkSrc('discrepancy', d.src);
    for (const h of p.history || []) {
      if (!DATE.test(h.date || '')) err(w, 'history.date debe ser AAAA-MM-DD');
      if (!EVENT_TYPES.includes(h.type)) err(w, `history.type desconocido «${h.type}»`);
      checkSrc('history', h.src);
    }
    for (const k of p.keyDates || []) {
      if (!DATE.test(k.date || '')) err(w, 'keyDates.date debe ser AAAA-MM-DD');
      if (!['end', 'start', 'other'].includes(k.kind)) err(w, 'keyDates.kind inválido');
      checkSrc('keyDates', k.src);
    }
    if (!Array.isArray(p.monitor?.watch)) err(w, 'monitor.watch debe ser una lista');
    for (const u of p.monitor?.watch || []) if (!isUrl(u)) err(w, `monitor.watch con URL inválida ${u}`);
    for (const d of p.monitor?.officialDomains || []) if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) err(w, `monitor.officialDomains con dominio inválido ${d}`);
    if (p.monitor?.githubRepo && !/^[\w.-]+\/[\w.-]+$/.test(p.monitor.githubRepo)) err(w, 'monitor.githubRepo debe ser «dueño/repo»');
  }
  for (const x of data.excluded || []) {
    if (!x.id || !x.reason || !Array.isArray(x.src) || !x.src.length) errors.push(`excluded ${x.id || '?'}: necesita id, motivo y fuente`);
  }
  return errors;
}
