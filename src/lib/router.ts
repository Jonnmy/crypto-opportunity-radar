// Enrutador por hash (#/ruta): funciona en GitHub Pages sin configuración de servidor.
import { useSyncExternalStore } from 'react';

function current(): string {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
}

export function useRoute(): { path: string; parts: string[]; query: URLSearchParams } {
  const raw = useSyncExternalStore(
    (l) => {
      window.addEventListener('hashchange', l);
      return () => window.removeEventListener('hashchange', l);
    },
    current,
  );
  const [path, q = ''] = raw.split('?');
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(q) };
}

export function navigate(to: string) {
  location.hash = to;
}

export function setQuery(params: Record<string, string | null>) {
  const [path, q = ''] = current().split('?');
  const sp = new URLSearchParams(q);
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === '') sp.delete(k);
    else sp.set(k, v);
  }
  const s = sp.toString();
  history.replaceState(null, '', `#${path}${s ? '?' + s : ''}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
