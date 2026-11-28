// Carga de datos: curados (incluidos en la app) + señales automáticas (public/data, se pueden recargar).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import curatedJson from '../../data/projects.json';
import type { CuratedData, DiscoveriesData, EventsData, Project, ProjectSignals, RadarData, RadarEvent, RunsData } from './types';
import { scoreProject, verdict, type ScoreResult, type Verdict } from './scoring';
import { checkCompat, type Compat } from './compat';
import { usePersonal, actions } from './store';
import { EVENT } from './labels';

export const curated = curatedJson as unknown as CuratedData;

export interface Enriched {
  p: Project;
  s: ProjectSignals | null;
  score: ScoreResult;
  verdict: Verdict;
  compat: Compat | null;
}

interface Ctx {
  loading: boolean;
  error: string | null;
  radar: RadarData | null;
  discoveries: DiscoveriesData | null;
  events: RadarEvent[];
  runs: RunsData | null;
  items: Enriched[];
  byId: Record<string, Enriched>;
  reload: () => Promise<void>;
  local: LocalApi;
}

interface LocalApi {
  available: boolean;
  running: boolean;
  lastResult: string | null;
  run: () => Promise<void>;
}

const DataCtx = createContext<Ctx | null>(null);

async function getJson<T>(name: string, bust: boolean): Promise<T | null> {
  const res = await fetch(`./data/${name}${bust ? `?t=${Date.now()}` : ''}`, { cache: bust ? 'no-store' : 'default' });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

function curatedEvents(projects: Project[]): RadarEvent[] {
  return projects.flatMap((p) =>
    p.history.map((h, i) => {
      const src = p.sources.find((s) => s.id === h.src[0]);
      return {
        id: `cur-${p.id}-${i}`,
        date: h.date + 'T12:00:00Z',
        projectId: p.id,
        type: h.type,
        title: `${p.name}: ${EVENT[h.type].label.toLowerCase()}`,
        detail: h.text,
        source: src ? { name: src.title, url: src.url } : null,
        verified: true,
        origin: 'curated' as const,
      };
    }),
  );
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [radar, setRadar] = useState<RadarData | null>(null);
  const [discoveries, setDiscoveries] = useState<DiscoveriesData | null>(null);
  const [autoEvents, setAutoEvents] = useState<RadarEvent[]>([]);
  const [runs, setRuns] = useState<RunsData | null>(null);
  const [localAvailable, setLocalAvailable] = useState(false);
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const personal = usePersonal();

  const load = useCallback(async (bust = false) => {
    setLoading(true);
    setError(null);
    try {
      const [r, d, e, ru] = await Promise.all([
        getJson<RadarData>('radar.json', bust),
        getJson<DiscoveriesData>('discoveries.json', bust),
        getJson<EventsData>('events.json', bust),
        getJson<RunsData>('runs.json', bust),
      ]);
      setRadar(r);
      setDiscoveries(d);
      setAutoEvents(e?.events ?? []);
      setRuns(ru);
      if (!r) setError('Aún no hay datos automáticos: ejecuta la recopilación (npm run collect) o espera a la próxima ejecución programada.');
    } catch (err) {
      setError('No se pudieron cargar los datos automáticos: ' + (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // ¿La app corre en tu PC con el servidor local? Entonces se puede lanzar la recopilación desde aquí.
    // En un hosting estático (GitHub Pages) no existe la API: no se consulta.
    if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
    fetch('./api/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setLocalAvailable(!!j?.collector))
      .catch(() => setLocalAvailable(false));
  }, [load]);

  const runLocal = useCallback(async () => {
    setRunning(true);
    setLastResult(null);
    try {
      const res = await fetch('./api/collect', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar': '1' } });
      const j = await res.json().catch(() => ({}));
      setLastResult(j.message || (res.ok ? 'Recopilación terminada.' : 'La recopilación falló.'));
      await load(true);
    } catch (e) {
      setLastResult('No se pudo contactar con el servidor local: ' + (e as Error).message);
    } finally {
      setRunning(false);
    }
  }, [load]);

  const items = useMemo<Enriched[]>(() => {
    const now = Date.now();
    return curated.projects.map((p) => {
      const s = radar?.projects?.[p.id] ?? null;
      const score = scoreProject(p, s, now);
      return { p, s, score, verdict: verdict(p, score), compat: personal.pc ? checkCompat(p, personal.pc) : null };
    });
  }, [radar, personal.pc]);

  const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.p.id, i])), [items]);
  const events = useMemo(
    () => [...autoEvents, ...curatedEvents(curated.projects)].sort((a, b) => b.date.localeCompare(a.date)),
    [autoEvents],
  );

  useEffect(() => {
    actions.rememberProjects(curated.projects.map((p) => p.id));
  }, []);

  const value: Ctx = {
    loading, error, radar, discoveries, events, runs, items, byId,
    reload: () => load(true),
    local: { available: localAvailable, running, lastResult, run: runLocal },
  };
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export function useData(): Ctx {
  const c = useContext(DataCtx);
  if (!c) throw new Error('useData fuera de DataProvider');
  return c;
}

/** Repositorio de GitHub de este despliegue (para enlazar a Actions). */
export function detectRepo(settingsRepo: string): string | null {
  if (settingsRepo) return settingsRepo;
  const env = import.meta.env.VITE_GITHUB_REPO as string | undefined;
  if (env) return env;
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/);
  const seg = location.pathname.split('/').filter(Boolean)[0];
  return m && seg ? `${m[1]}/${seg}` : null;
}
