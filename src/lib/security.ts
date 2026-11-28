// Verificación de enlaces: ¿el dominio coincide con el sitio oficial registrado en la ficha?
// Es una comprobación local, sin red. No prueba que un sitio sea seguro: solo señala lo que no coincide.
import type { Project } from './types';

export type LinkVerdict = 'official' | 'github' | 'social' | 'other' | 'risky';

export interface LinkCheck {
  key: string;
  url: string;
  host: string;
  verdict: LinkVerdict;
  text: string;
}

const SOCIAL = /(^|\.)(x\.com|twitter\.com|t\.me|telegram\.me|discord\.(gg|com)|medium\.com|youtube\.com|linkedin\.com)$/i;
const RISKY_TLDS = new Set(['zip', 'mov', 'xyz', 'top', 'click', 'link', 'gq', 'tk', 'ml', 'cf', 'ga', 'work', 'support', 'country', 'rest']);
const BAIT = /(claim|airdrop|free|bonus|giveaway|wallet-?connect|validate|verify)s?[-.]/i;

export const hostname = (url: string): string | null => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};

/** Dominio registrable aproximado (últimas dos etiquetas; tres si el penúltimo es co/com/org…). */
export const rootOf = (host: string): string => {
  const parts = host.split('.');
  const two = parts.slice(-2);
  return parts.length >= 3 && /^(co|com|org|net|gov|ac)$/.test(two[0]) && two[1].length === 2 ? parts.slice(-3).join('.') : two.join('.');
};

export function officialRoots(p: Project): Set<string> {
  const hosts = [hostname(p.links.website), ...(p.monitor.officialDomains ?? []).map((d) => hostname('https://' + d))].filter((h): h is string => !!h);
  return new Set(hosts.map(rootOf));
}

export function checkLinks(p: Project): LinkCheck[] {
  const roots = officialRoots(p);
  const out: LinkCheck[] = [];
  for (const [key, url] of Object.entries(p.links)) {
    if (!url) continue;
    const host = hostname(url);
    if (!host) {
      out.push({ key, url, host: url, verdict: 'risky', text: 'Enlace no válido.' });
      continue;
    }
    const tld = host.split('.').pop() ?? '';
    let verdict: LinkVerdict;
    let text: string;
    if (host.includes('xn--') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      verdict = 'risky';
      text = 'Dirección con caracteres internacionales o una IP: verifica antes de abrir.';
    } else if (roots.has(rootOf(host))) {
      verdict = 'official';
      text = 'Coincide con el dominio oficial de la ficha.';
    } else if (host === 'github.com') {
      verdict = 'github';
      text = 'Repositorio en GitHub: comprueba que el propietario sea el del proyecto.';
    } else if (SOCIAL.test(host)) {
      verdict = 'social';
      text = 'Red social: sirve para anuncios, pero no verifica el sitio oficial. No sigas enlaces de allí sin comprobarlos.';
    } else if (RISKY_TLDS.has(tld) || BAIT.test(host)) {
      verdict = 'risky';
      text = 'Dominio con rasgos de sitio desechable o de phishing: verifica que sea oficial.';
    } else {
      verdict = 'other';
      text = 'Dominio distinto del sitio oficial: confirma en la web oficial que lo enlaza.';
    }
    if (key === 'download' && verdict !== 'official') {
      verdict = verdict === 'risky' ? 'risky' : 'other';
      text = 'Descarga alojada fuera del dominio oficial: revisa la firma o el hash antes de ejecutar nada. La app nunca descarga ni ejecuta archivos por ti.';
    }
    out.push({ key, url, host, verdict, text });
  }
  return out;
}

export const LINK_LABEL: Record<string, string> = {
  website: 'Sitio web', docs: 'Documentación', github: 'GitHub', x: 'X (Twitter)', discord: 'Discord', telegram: 'Telegram', download: 'Descarga',
};
