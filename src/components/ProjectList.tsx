import { useMemo, useState } from 'react';
import type { Enriched } from '../lib/data';
import type { CategoryId, RewardTier, StatusId } from '../lib/types';
import { CATEGORY, CATEGORY_ORDER, COMPAT, STATUS, TIER } from '../lib/labels';
import { useRoute, setQuery } from '../lib/router';
import { norm, daysAgo } from '../lib/format';
import { usePersonal } from '../lib/store';
import { LIFECYCLE, LIFECYCLE_ORDER, REWARD_CLASS, investmentOf, lifecycleOf, rewardClassOf, type Lifecycle, type RewardClass } from '../lib/classify';
import { ProjectCard } from './ProjectCard';
import { Empty, Badge } from './ui';
import { Icon } from './Icon';

type Sort = 'score' | 'name' | 'recent' | 'compat';

export function ProjectList({ items, fixedCategory }: { items: Enriched[]; fixedCategory?: CategoryId }) {
  const { query } = useRoute();
  const personal = usePersonal();
  const [showFilters, setShowFilters] = useState(true);
  const q = query.get('q') ?? '';
  const cat = (query.get('cat') as CategoryId | null) ?? '';
  const status = (query.get('estado') as StatusId | null) ?? '';
  const tier = (query.get('recompensa') as RewardTier | null) ?? '';
  const minScore = Number(query.get('min') ?? 0);
  const compat = query.get('compat') ?? '';
  const discovered = query.get('desde') ?? '';
  const windows = query.get('windows') === '1';
  const free = query.get('gratis') === '1';
  const fase = (query.get('fase') as Lifecycle | null) ?? '';
  const cobro = (query.get('cobro') as RewardClass | null) ?? '';
  const inv = query.get('inv') ?? '';
  const conf = query.get('conf') ?? '';
  const gpu = query.get('gpu') ?? '';
  const sort = (query.get('orden') as Sort) ?? 'score';

  const filtered = useMemo(() => {
    let list = items;
    if (fixedCategory) list = list.filter((e) => e.p.category === fixedCategory || e.p.alsoIn.includes(fixedCategory));
    else if (cat) list = list.filter((e) => e.p.category === cat || e.p.alsoIn.includes(cat));
    if (q) {
      const nq = norm(q);
      list = list.filter((e) => norm(`${e.p.name} ${e.p.tagline} ${e.p.description} ${e.p.token.symbol ?? ''} ${e.p.chain ?? ''}`).includes(nq));
    }
    if (status) list = list.filter((e) => e.p.status.includes(status));
    if (tier) list = list.filter((e) => e.p.rewards.tier === tier);
    if (fase) list = list.filter((e) => lifecycleOf(e.p) === fase);
    if (cobro) list = list.filter((e) => rewardClassOf(e.p) === cobro);
    if (inv) list = list.filter((e) => investmentOf(e.p) === inv);
    if (conf) list = list.filter((e) => e.score.confidence === conf);
    if (gpu) list = list.filter((e) => (gpu === 'req' ? e.p.participation.gpu === 'required' : e.p.participation.gpu !== 'required'));
    if (minScore) list = list.filter((e) => e.score.total >= minScore);
    if (compat) list = list.filter((e) => e.compat?.result === compat);
    if (windows) list = list.filter((e) => e.p.participation.os.windows === 'yes');
    if (free) list = list.filter((e) => e.p.participation.upfront === 'none' && e.p.participation.staking !== 'required');
    if (discovered) {
      const days = Number(discovered);
      list = list.filter((e) => (daysAgo(e.p.discoveredAt) ?? 9999) <= days);
    }
    const sorted = [...list];
    if (sort === 'name') sorted.sort((a, b) => a.p.name.localeCompare(b.p.name));
    else if (sort === 'recent') sorted.sort((a, b) => b.p.discoveredAt.localeCompare(a.p.discoveredAt) || b.score.total - a.score.total);
    else if (sort === 'compat') sorted.sort((a, b) => (a.compat ? COMPAT[a.compat.result].rank : 9) - (b.compat ? COMPAT[b.compat.result].rank : 9) || b.score.total - a.score.total);
    else sorted.sort((a, b) => b.score.total - a.score.total);
    return sorted;
  }, [items, fixedCategory, fase, cobro, inv, conf, gpu, cat, q, status, tier, minScore, compat, windows, free, discovered, sort]);

  const active = [fase, cobro, inv, conf, gpu, q, cat, status, tier, minScore ? 'x' : '', compat, discovered, windows ? 'x' : '', free ? 'x' : ''].filter(Boolean).length;

  return (
    <div className="stack-lg">
      <div className="card tight">
        <div className="row between wrap" style={{ gap: 10 }}>
          <div className="search" style={{ maxWidth: 360 }}>
            <Icon name="search" />
            <input className="input" style={{ paddingLeft: 34 }} placeholder="Filtrar por nombre, token, red…" value={q} onChange={(e) => setQuery({ q: e.target.value })} aria-label="Buscar en la lista" />
          </div>
          <div className="row wrap">
            <span className="small muted">{filtered.length} de {fixedCategory ? items.filter((e) => e.p.category === fixedCategory || e.p.alsoIn.includes(fixedCategory)).length : items.length}</span>
            <select className="input" style={{ width: 190 }} value={sort} onChange={(e) => setQuery({ orden: e.target.value === 'score' ? null : e.target.value })} aria-label="Ordenar">
              <option value="score">Mayor puntuación</option>
              <option value="compat">Más compatibles con mi PC</option>
              <option value="recent">Descubiertos recientemente</option>
              <option value="name">Nombre (A–Z)</option>
            </select>
            <button className="btn sm" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
              <Icon name="filter" /> Filtros {active > 0 && <Badge tone="green">{active}</Badge>}
            </button>
          </div>
        </div>
        {showFilters && (
          <div className="grid g4" style={{ marginTop: 12 }}>
            {!fixedCategory && (
              <div className="field">
                <label htmlFor="f-cat">Categoría</label>
                <select id="f-cat" className="input" value={cat} onChange={(e) => setQuery({ cat: e.target.value })}>
                  <option value="">Todas</option>
                  {CATEGORY_ORDER.map((c) => <option key={c} value={c}>{CATEGORY[c].label}</option>)}
                </select>
              </div>
            )}
            <div className="field">
              <label htmlFor="f-fase">Fase del proyecto</label>
              <select id="f-fase" className="input" value={fase} onChange={(e) => setQuery({ fase: e.target.value })}>
                <option value="">Todos</option>
                {LIFECYCLE_ORDER.map((k) => <option key={k} value={k}>{LIFECYCLE[k].label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-cobro">Tipo de recompensa</label>
              <select id="f-cobro" className="input" value={cobro} onChange={(e) => setQuery({ cobro: e.target.value })}>
                <option value="">Todos</option>
                {(Object.keys(REWARD_CLASS) as RewardClass[]).map((k) => <option key={k} value={k}>{REWARD_CLASS[k].label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-inv">Inversión inicial</label>
              <select id="f-inv" className="input" value={inv} onChange={(e) => setQuery({ inv: e.target.value })}>
                <option value="">Todos</option>
                <option value="none">Sin inversión</option>
                <option value="small">Pequeña</option>
                <option value="large">Importante (licencia, staking, hardware)</option>
                <option value="unknown">Sin información</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-conf">Nivel de confianza</label>
              <select id="f-conf" className="input" value={conf} onChange={(e) => setQuery({ conf: e.target.value })}>
                <option value="">Todos</option>
                <option value="alto">Alto</option>
                <option value="medio">Medio</option>
                <option value="bajo">Bajo</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-gpu">GPU</label>
              <select id="f-gpu" className="input" value={gpu} onChange={(e) => setQuery({ gpu: e.target.value })}>
                <option value="">Todos</option>
                <option value="req">Requiere GPU</option>
                <option value="nogpu">Sin GPU obligatoria</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-st">Estado</label>
              <select id="f-st" className="input" value={status} onChange={(e) => setQuery({ estado: e.target.value })}>
                <option value="">Todos</option>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-tier">Recompensas</label>
              <select id="f-tier" className="input" value={tier} onChange={(e) => setQuery({ recompensa: e.target.value })}>
                <option value="">Todas</option>
                {Object.entries(TIER).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-min">Puntuación mínima: {minScore}</label>
              <input id="f-min" type="range" min={0} max={90} step={5} value={minScore} onChange={(e) => setQuery({ min: e.target.value === '0' ? null : e.target.value })} style={{ accentColor: 'var(--green)', height: 36 }} />
            </div>
            <div className="field">
              <label htmlFor="f-compat">Compatibilidad con mi PC</label>
              <select id="f-compat" className="input" value={compat} onChange={(e) => setQuery({ compat: e.target.value })} disabled={!personal.pc}>
                <option value="">{personal.pc ? 'Cualquiera' : 'Registra tu PC primero'}</option>
                {Object.entries(COMPAT).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-desde">Descubierto</label>
              <select id="f-desde" className="input" value={discovered} onChange={(e) => setQuery({ desde: e.target.value })}>
                <option value="">En cualquier fecha</option>
                <option value="7">Últimos 7 días</option>
                <option value="30">Últimos 30 días</option>
                <option value="90">Últimos 90 días</option>
              </select>
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <div className="chips">
                <button className={`chip${windows ? ' on' : ''}`} onClick={() => setQuery({ windows: windows ? null : '1' })} aria-pressed={windows}>Funciona en Windows</button>
                <button className={`chip${free ? ' on' : ''}`} onClick={() => setQuery({ gratis: free ? null : '1' })} aria-pressed={free}>Sin inversión</button>
              </div>
            </div>
            {active > 0 && (
              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <button className="btn ghost sm" onClick={() => setQuery({ q: null, cat: null, estado: null, recompensa: null, min: null, compat: null, desde: null, windows: null, gratis: null, fase: null, cobro: null, inv: null, conf: null, gpu: null })}>
                  <Icon name="x" /> Quitar filtros
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {filtered.length ? (
        <div className="cards">{filtered.map((e) => <ProjectCard key={e.p.id} e={e} />)}</div>
      ) : (
        <Empty icon="search" title="Ningún proyecto coincide con los filtros">Prueba a quitar alguno o revisa «Nuevos descubrimientos» para ver candidatos sin verificar.</Empty>
      )}
    </div>
  );
}
