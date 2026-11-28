import { useEffect, useMemo, useRef, useState } from 'react';
import { useRoute, navigate } from './lib/router';
import { useData } from './lib/data';
import { usePersonal } from './lib/store';
import { CATEGORY } from './lib/labels';
import type { CategoryId } from './lib/types';
import { norm, relative, fmtDateTime } from './lib/format';
import { Icon, RadarMark } from './components/Icon';
import { Logo } from './components/ui';
import { Dashboard } from './pages/Dashboard';
import { Discoveries } from './pages/Discoveries';
import { Opportunities } from './pages/Opportunities';
import { ProjectDetail } from './pages/ProjectDetail';
import { PcPage } from './pages/PcPage';
import { Calculator } from './pages/Calculator';
import { Watchlist } from './pages/Watchlist';
import { Alerts } from './pages/Alerts';
import { Settings } from './pages/Settings';

const CAT_NAV: { id: CategoryId; icon: string }[] = [
  { id: 'bandwidth', icon: 'wifi' },
  { id: 'gpu', icon: 'gpu' },
  { id: 'cpu', icon: 'cpu' },
  { id: 'ai-data', icon: 'brain' },
  { id: 'storage', icon: 'db' },
  { id: 'nodes', icon: 'server' },
  { id: 'mining', icon: 'bolt' },
  { id: 'testnets', icon: 'flask' },
];

export default function App() {
  const { path, parts } = useRoute();
  const { radar, events, discoveries, items } = useData();
  const personal = usePersonal();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [path]);

  const unread = events.filter((e) => !personal.readEvents.includes(e.id) && e.type !== 'press' && !personal.settings.mutedAlertTypes.includes(e.type)).length;
  const newCandidates = useMemo(() => {
    if (!discoveries?.generatedAt) return 0;
    const ref = new Date(discoveries.generatedAt).getTime();
    return discoveries.candidates.filter((c) => !c.baseline && ref - new Date(c.firstSeen).getTime() <= 7 * 86400000 && personal.candidateMarks[c.key] !== 'dismissed').length;
  }, [discoveries, personal.candidateMarks]);
  const watching = Object.values(personal.watch).filter((w) => w.status !== 'discarded').length;

  const link = (to: string, label: string, icon: string, extra?: React.ReactNode, match?: boolean) => {
    const active = match ?? (to === '/' ? path === '/' : path === to || path.startsWith(to + '/'));
    return (
      <a href={`#${to}`} className={`nav-link${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
        <Icon name={icon} />
        <span>{label}</span>
        {extra}
      </a>
    );
  };

  let page: React.ReactNode;
  const [head, arg] = parts;
  if (!head) page = <Dashboard />;
  else if (head === 'nuevos') page = <Discoveries />;
  else if (head === 'oportunidades') page = <Opportunities />;
  else if (head === 'categoria' && arg && arg in CATEGORY) page = <Opportunities category={arg as CategoryId} />;
  else if (head === 'proyecto' && arg) page = <ProjectDetail id={arg} />;
  else if (head === 'mi-pc') page = <PcPage />;
  else if (head === 'calculadora') page = <Calculator />;
  else if (head === 'watchlist') page = <Watchlist />;
  else if (head === 'alertas') page = <Alerts />;
  else if (head === 'configuracion') page = <Settings />;
  else page = <NotFound />;

  const stale = radar?.generatedAt ? (Date.now() - new Date(radar.generatedAt).getTime()) / 86400000 > 9 : true;

  return (
    <div className="app">
      <div className={`overlay${open ? ' open' : ''}`} onClick={() => setOpen(false)} />
      <nav className={`sidebar${open ? ' open' : ''}`} aria-label="Navegación principal">
        <a href="#/" className="brand">
          <RadarMark />
          <div>
            <div className="brand-name">Crypto Opportunity Radar</div>
            <div className="brand-sub">DePIN · Compute · Nodes</div>
          </div>
        </a>
        {link('/', 'Dashboard', 'home')}
        {link('/nuevos', 'Nuevos descubrimientos', 'spark', newCandidates ? <span className="nav-count hot">{newCandidates}</span> : null)}
        {link('/oportunidades', 'Todas las oportunidades', 'grid', <span className="nav-count">{items.length}</span>)}
        <div className="nav-group">Categorías</div>
        {CAT_NAV.map((c) => (
          <a key={c.id} href={`#/categoria/${c.id}`} className={`nav-link${head === 'categoria' && arg === c.id ? ' active' : ''}`}>
            <Icon name={c.icon} style={{ color: CATEGORY[c.id].color }} />
            <span>{CATEGORY[c.id].label}</span>
            <span className="nav-count">{items.filter((e) => e.p.category === c.id || e.p.alsoIn.includes(c.id)).length}</span>
          </a>
        ))}
        <div className="nav-group">Herramientas</div>
        {link('/mi-pc', 'Compatibilidad con mi PC', 'monitor')}
        {link('/calculadora', 'Calculadora de rentabilidad', 'calc')}
        <div className="nav-group">Seguimiento</div>
        {link('/watchlist', 'Watchlist', 'star', watching ? <span className="nav-count">{watching}</span> : null)}
        {link('/alertas', 'Alertas', 'bell', unread ? <span className="nav-count hot">{unread}</span> : null)}
        {link('/configuracion', 'Configuración', 'gear')}
        <div style={{ marginTop: 'auto', padding: '18px 10px 0' }} className="tiny faint">
          Herramienta de investigación. No es asesoramiento financiero ni garantiza recompensas.
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <button className="btn icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Abrir menú">
            <Icon name="menu" />
          </button>
          <GlobalSearch />
          <a href="#/configuracion" className="top-status" title={radar?.generatedAt ? `Última recopilación: ${fmtDateTime(radar.generatedAt)}` : 'Sin datos automáticos'}>
            <span className={`pulse${stale ? ' warn' : ''}`} />
            <span className="label-long">Actualizado</span>
            <span>{radar?.generatedAt ? relative(radar.generatedAt) : 'sin datos'}</span>
          </a>
        </header>
        <main className="content" key={path}>{page}</main>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const { items, discoveries } = useData();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = useMemo(() => {
    const nq = norm(q);
    if (nq.length < 2) return [];
    const proj = items
      .filter((e) => norm(`${e.p.name} ${e.p.tagline} ${e.p.token.symbol ?? ''} ${e.p.category}`).includes(nq))
      .slice(0, 7)
      .map((e) => ({ href: `#/proyecto/${e.p.id}`, title: e.p.name, sub: e.p.tagline, image: e.s?.market?.image ?? null, tag: `${e.score.total}/100` }));
    const cands = (discoveries?.candidates ?? [])
      .filter((c) => norm(`${c.name} ${c.extra?.symbol ?? ''}`).includes(nq))
      .slice(0, 5)
      .map((c) => ({ href: `#/nuevos?q=${encodeURIComponent(c.name)}`, title: c.name, sub: `Candidato sin verificar · ${c.sourceName}`, image: (c.extra?.image as string) ?? null, tag: 'candidato' }));
    return [...proj, ...cands];
  }, [q, items, discoveries]);

  return (
    <div className="search">
      <Icon name="search" />
      <input
        ref={ref}
        placeholder="Buscar proyectos, tokens o candidatos…  ( / )"
        value={q}
        onChange={(e) => { setQ(e.target.value); setSel(0); }}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          if (e.key === 'Enter' && results[sel]) { navigate(results[sel].href.slice(1)); setQ(''); ref.current?.blur(); }
          if (e.key === 'Escape') { setQ(''); ref.current?.blur(); }
        }}
        aria-label="Búsqueda global"
        role="combobox"
        aria-expanded={focused && results.length > 0}
      />
      {focused && q.length >= 2 && (
        <div className="search-results" role="listbox">
          {results.length ? results.map((r, i) => (
            <a key={r.href + i} href={r.href} className={i === sel ? 'sel' : ''} onMouseDown={() => setQ('')} role="option" aria-selected={i === sel}>
              <Logo name={r.title} image={r.image} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 550, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</div>
                <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.sub}</div>
              </div>
              <span className="tiny mono faint">{r.tag}</span>
            </a>
          )) : <div className="small muted" style={{ padding: 14 }}>Sin resultados para «{q}».</div>}
        </div>
      )}
    </div>
  );
}

function NotFound() {
  return (
    <div className="empty" style={{ marginTop: 40 }}>
      <Icon name="search" />
      <div style={{ fontWeight: 550, color: 'var(--text-2)' }}>Esta página no existe</div>
      <a href="#/" className="btn sm" style={{ marginTop: 12 }}>Volver al dashboard</a>
    </div>
  );
}
