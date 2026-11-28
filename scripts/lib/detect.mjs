// Reglas para clasificar publicaciones y titulares en tipos de evento. Son heurísticas:
// los eventos creados con ellas se marcan como «sin verificar» en la interfaz.
import { sha1, escapeRegex } from './util.mjs';

const RULES = [
  ['security-incident', /\b(security incident|exploit(ed)?|hack(ed)?|vulnerabilit|malicious|compromis|phishing|scam alert|incidente de seguridad)\b/i],
  ['token-launch', /\b(TGE|token generation event|token launch|launch(es|ed)? (its |the )?token|airdrop (is )?(now )?(live|claim)|claim(ing)? (is |are )?(now )?(live|open)|listing on)\b/i],
  ['testnet-open', /\b(incentivi[sz]ed testnet|testnet (is )?(now )?(live|launch|open|begins)|launch(es|ing|ed)? (the |its )?(public )?testnet|testnet phase \d)\b/i],
  ['campaign-closed', /\b(ends?|ended|closing|closes|sunset(ting)?|deprecat(ed|ing|ion)|discontinu|wind(ing)? down|shut(ting)? down|final (day|week)|paused)\b/i],
  ['registration-open', /\b((waitlist|registrations?|sign[- ]?ups?|applications?|whitelist) (is |are )?(now )?open|open(s|ing)? (registrations?|applications?|the waitlist))\b/i],
  ['rewards-start', /\b(rewards? (are |is )?(now )?(live|start|begin)|mainnet (is )?(now )?live|mainnet launch|launch(es|ed)? mainnet|payouts? (start|begin))\b/i],
  ['requirements-change', /\b(hardware requirements?|minimum (spec|requirement)s?|supported (gpus|devices|hardware)|requirements? (update|change))\b/i],
  ['points-change', /\b(season \d+|points? (program|system|update|changes?|multiplier)|epoch \d+)\b/i],
  ['new-campaign', /\b(campaign|quests?|incentive program|ambassador program|node sale)\b/i],
];

export function classifyTitle(text) {
  for (const [type, re] of RULES) if (re.test(text)) return type;
  return null;
}

const CATEGORY_HINTS = [
  ['bandwidth', /\b(bandwidth|proxy|vpn|internet sharing|residential ip|relay)\b/i],
  ['mining', /(miner|mining|hashrate|proof[- ]of[- ]work|pow chain)/i],
  ['gpu', /\b(gpu|render(ing)?|graphics|cuda)\b/i],
  ['storage', /\b(storage|disk|filecoin|ipfs|arweave|pinning)\b/i],
  ['ai-data', /\b(ai|machine learning|inference|training|dataset|data network|llm)\b/i],
  ['cpu', /\b(cpu|compute|computing|prover|zk proof)\b/i],
  ['testnets', /\b(testnet|points|airdrop|quest)\b/i],
  ['nodes', /\b(node|validator|operator)\b/i],
];

export function guessCategory(text) {
  for (const [cat, re] of CATEGORY_HINTS) if (re.test(text)) return cat;
  return null;
}

export function keywordRegex(keywords) {
  const parts = keywords.filter(Boolean).map((k) => escapeRegex(k.trim()));
  if (!parts.length) return null;
  return new RegExp(`(^|[^\\w$])(${parts.join('|')})(?=$|[^\\w])`, 'i');
}

export function eventId(type, projectId, key) {
  return sha1(`${type}|${projectId ?? '-'}|${key}`).slice(0, 16);
}

export const EVENT_TITLES = {
  'new-project': 'Proyecto nuevo detectado',
  'new-campaign': 'Nueva campaña',
  'testnet-open': 'Abre o lanza testnet',
  'registration-open': 'Apertura de registros',
  'rewards-start': 'Inicio de recompensas',
  'token-launch': 'Lanzamiento de token',
  'campaign-closed': 'Cierre o pausa de programa',
  'requirements-change': 'Cambio en requisitos',
  'points-change': 'Cambio en el sistema de puntos',
  suspicious: 'Posible actividad sospechosa',
  stale: 'Proyecto sin actualizaciones',
  'site-down': 'Sitio oficial caído',
  'site-recovered': 'Sitio oficial recuperado',
  'security-incident': 'Incidente de seguridad',
  'status-change': 'Cambio de estado',
  press: 'Mención en prensa',
};

/** ¿Un repositorio parece un bot de farmeo o un script de terceros riesgoso? */
export function looksLikeFarmingRepo(text, pattern) {
  return new RegExp(pattern, 'i').test(text);
}

const RISKY_TLDS = new Set(['zip', 'mov', 'xyz', 'top', 'click', 'link', 'gq', 'tk', 'ml', 'cf', 'ga', 'work', 'support', 'country', 'rest']);
const SOCIAL_HOSTS = /(^|\.)(x\.com|twitter\.com|t\.me|telegram\.me|discord\.(gg|com)|facebook\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|medium\.com|linktr\.ee|bit\.ly|tinyurl\.com)$/i;
const BAIT = /(claim|airdrop|free|bonus|giveaway|wallet-?connect|validate|verify|reward)s?[-.]/i;

/** Avisos sobre un enlace descubierto automáticamente. No prueban que sea una estafa: piden verificar el dominio. */
export function domainWarnings(url) {
  let u;
  try { u = new URL(url); } catch { return []; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const out = [];
  const tld = host.split('.').pop();
  if (SOCIAL_HOSTS.test(host)) out.push('El enlace es de una red social o acortador: no prueba cuál es el sitio oficial. Búscalo en la web oficial o en CoinGecko.');
  if (host.includes('xn--')) out.push('Dominio con caracteres internacionales (punycode): puede imitar a otro sitio.');
  if (RISKY_TLDS.has(tld)) out.push(`Dominio .${tld}: terminación muy usada en sitios desechables; verifica que sea el oficial.`);
  if (BAIT.test(host)) out.push('El dominio incluye palabras de gancho (claim, airdrop, free…): típico de sitios de phishing.');
  if ((host.match(/-/g) || []).length >= 3) out.push('Dominio con muchos guiones: sospechoso.');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) out.push('La dirección es una IP, no un dominio.');
  return out;
}
