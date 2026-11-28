// Datos personales en localStorage: watchlist, notas, PC, alertas leídas. Nunca credenciales.
import { useSyncExternalStore } from 'react';
import type { EventType, PersonalData, PcSpecs, WatchEntry, WatchStatus } from './types';
import { EVENT } from './labels';

export const STORAGE_KEY = 'crypto-radar.personal.v1';

const empty = (): PersonalData => ({ v: 1, watch: {}, candidateMarks: {}, pc: null, readEvents: [], firstSeenProjects: {}, settings: { repo: '', mutedAlertTypes: [] } });

// Campos que jamás deben guardarse aunque vengan en un respaldo importado.
const FORBIDDEN = /(seed|mnemonic|private.?key|secret|password|passphrase)/i;

export function sanitize(raw: unknown): PersonalData {
  const base = empty();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<PersonalData>;
  const watch: Record<string, WatchEntry> = {};
  for (const [id, w] of Object.entries(r.watch || {})) {
    if (!w || typeof w !== 'object' || !/^[a-z0-9-]+$/.test(id)) continue;
    const status = (['interested', 'researching', 'pending-signup', 'participating', 'paused', 'discarded'] as WatchStatus[]).includes(w.status) ? w.status : 'interested';
    const notes = typeof w.notes === 'string' ? w.notes.slice(0, 5000) : '';
    watch[id] = { status, notes, addedAt: String(w.addedAt || new Date().toISOString()), updatedAt: String(w.updatedAt || new Date().toISOString()) };
  }
  const marks: PersonalData['candidateMarks'] = {};
  for (const [k, v] of Object.entries(r.candidateMarks || {})) if (v === 'investigate' || v === 'dismissed') marks[k] = v;
  let pc: PcSpecs | null = null;
  if (r.pc && typeof r.pc === 'object') {
    pc = { ...defaultPc(), ...Object.fromEntries(Object.entries(r.pc).filter(([k]) => !FORBIDDEN.test(k) && k in defaultPc())) } as PcSpecs;
  }
  return {
    v: 1,
    watch,
    candidateMarks: marks,
    pc,
    readEvents: Array.isArray(r.readEvents) ? r.readEvents.filter((x) => typeof x === 'string').slice(-2000) : [],
    firstSeenProjects: typeof r.firstSeenProjects === 'object' && r.firstSeenProjects ? Object.fromEntries(Object.entries(r.firstSeenProjects).filter(([, v]) => typeof v === 'string')) : {},
    settings: {
      repo: typeof r.settings?.repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(r.settings.repo) ? r.settings.repo : '',
      mutedAlertTypes: Array.isArray(r.settings?.mutedAlertTypes) ? (r.settings.mutedAlertTypes as unknown[]).filter((x): x is EventType => typeof x === 'string' && x in EVENT) : [],
    },
  };
}

export function defaultPc(): PcSpecs {
  return { os: '', cpu: '', cores: null, threads: null, ramGB: null, gpu: '', gpuVendor: '', vramGB: null, diskFreeGB: null, storageType: '', uploadMbps: null, downloadMbps: null, country: '', kwhPrice: null, currency: 'USD', connection: '', bandwidthSharePct: null, fxDop: null, watts: null };
}

let state: PersonalData = load();
const listeners = new Set<() => void>();

function load(): PersonalData {
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    return empty();
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* almacenamiento lleno o bloqueado: los cambios siguen en memoria */
  }
  listeners.forEach((l) => l());
}

export function update(fn: (d: PersonalData) => PersonalData) {
  state = fn(state);
  persist();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      state = load();
      listeners.forEach((l) => l());
    }
  });
}

export function usePersonal(): PersonalData {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const actions = {
  setWatch(id: string, status: WatchStatus | null) {
    update((d) => {
      const watch = { ...d.watch };
      const now = new Date().toISOString();
      if (status === null) delete watch[id];
      else watch[id] = { ...(watch[id] ?? { notes: '', addedAt: now }), status, updatedAt: now };
      return { ...d, watch };
    });
  },
  setNotes(id: string, notes: string) {
    update((d) => {
      const now = new Date().toISOString();
      const cur = d.watch[id] ?? { status: 'interested' as WatchStatus, addedAt: now, notes: '', updatedAt: now };
      return { ...d, watch: { ...d.watch, [id]: { ...cur, notes: notes.slice(0, 5000), updatedAt: now } } };
    });
  },
  markCandidate(key: string, mark: 'investigate' | 'dismissed' | null) {
    update((d) => {
      const m = { ...d.candidateMarks };
      if (mark) m[key] = mark;
      else delete m[key];
      return { ...d, candidateMarks: m };
    });
  },
  setPc(pc: PcSpecs | null) {
    update((d) => ({ ...d, pc }));
  },
  markRead(ids: string[]) {
    update((d) => ({ ...d, readEvents: [...new Set([...d.readEvents, ...ids])].slice(-2000) }));
  },
  markUnread(id: string) {
    update((d) => ({ ...d, readEvents: d.readEvents.filter((x) => x !== id) }));
  },
  rememberProjects(ids: string[]) {
    const missing = ids.filter((id) => !state.firstSeenProjects[id]);
    if (!missing.length) return;
    const now = new Date().toISOString();
    update((d) => ({ ...d, firstSeenProjects: { ...d.firstSeenProjects, ...Object.fromEntries(missing.map((id) => [id, now])) } }));
  },
  toggleAlertType(t: EventType) {
    update((d) => {
      const m = new Set(d.settings.mutedAlertTypes);
      if (m.has(t)) m.delete(t); else m.add(t);
      return { ...d, settings: { ...d.settings, mutedAlertTypes: [...m] } };
    });
  },
  setRepo(repo: string) {
    update((d) => ({ ...d, settings: { ...d.settings, repo } }));
  },
  importBackup(json: string): { ok: boolean; message: string } {
    try {
      const parsed = JSON.parse(json);
      const data = sanitize(parsed?.personal ?? parsed);
      state = data;
      persist();
      return { ok: true, message: `Respaldo importado: ${Object.keys(data.watch).length} proyectos en seguimiento.` };
    } catch {
      return { ok: false, message: 'El archivo no es un respaldo válido.' };
    }
  },
  exportBackup(): string {
    return JSON.stringify({ app: 'crypto-opportunity-radar', exportedAt: new Date().toISOString(), personal: state }, null, 2);
  },
  reset() {
    state = empty();
    persist();
  },
};
