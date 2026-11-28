import { useMemo, useState } from 'react';
import { useData } from '../lib/data';
import { actions, usePersonal } from '../lib/store';
import { CATEGORY, COMPAT, STATUS, TIER, WATCH } from '../lib/labels';
import type { WatchStatus } from '../lib/types';
import { fmtDate, relative } from '../lib/format';
import { Icon } from '../components/Icon';
import { Badge, Empty, Logo, Notice, PageHead, ScoreRing } from '../components/ui';

export function Watchlist() {
  const { byId, events } = useData();
  const personal = usePersonal();
  const [filter, setFilter] = useState<WatchStatus | ''>('');
  const [sort, setSort] = useState<'updated' | 'score' | 'name'>('updated');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const entries = useMemo(() => {
    let l = Object.entries(personal.watch).filter(([id]) => byId[id]).map(([id, w]) => ({ id, w, e: byId[id] }));
    if (filter) l = l.filter((x) => x.w.status === filter);
    l.sort((a, b) => sort === 'score' ? b.e.score.total - a.e.score.total : sort === 'name' ? a.e.p.name.localeCompare(b.e.p.name) : b.w.updatedAt.localeCompare(a.w.updatedAt));
    return l;
  }, [personal.watch, byId, filter, sort]);

  const all = Object.values(personal.watch);
  const orphan = Object.keys(personal.watch).filter((id) => !byId[id]);

  return (
    <div>
      <PageHead eyebrow="Seguimiento personal" title="Watchlist">
        Proyectos que sigues, su estado y tus notas. Se guarda solo en este navegador; haz un respaldo en Configuración.
      </PageHead>

      <div className="grid g6" style={{ marginBottom: 14 }}>
        {(Object.keys(WATCH) as WatchStatus[]).map((k) => (
          <button key={k} className={`card stat stat-btn${filter === k ? ' on' : ''}`} onClick={() => setFilter(filter === k ? '' : k)} aria-pressed={filter === k}>
            <div className="k">{WATCH[k].label}</div>
            <div className="v">{all.filter((w) => w.status === k).length}</div>
          </button>
        ))}
      </div>

      <div className="row wrap" style={{ marginBottom: 12 }}>
        {filter && <button className="btn ghost sm" onClick={() => setFilter('')}><Icon name="x" /> Quitar filtro «{WATCH[filter].label}»</button>}
        <label className="row small muted" style={{ marginLeft: 'auto', gap: 6 }}>Ordenar
          <select className="input sm" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="updated">Última actualización</option>
            <option value="score">Puntuación</option>
            <option value="name">Nombre</option>
          </select>
        </label>
      </div>

      {orphan.length > 0 && <div style={{ marginBottom: 12 }}><Notice kind="warn">{orphan.length} proyecto(s) de tu watchlist ya no están en el catálogo: {orphan.join(', ')}.</Notice></div>}

      {entries.length === 0 ? (
        <Empty icon="star" title={all.length ? 'Ningún proyecto con este estado' : 'Tu watchlist está vacía'}>
          {!all.length && <>Abre cualquier <a href="#/oportunidades">oportunidad</a> y elige un estado en «Mi seguimiento».</>}
        </Empty>
      ) : (
        <div className="stack">
          {entries.map(({ id, w, e }) => {
            const p = e.p;
            const recent = events.filter((ev) => ev.projectId === id && ev.date >= w.addedAt).slice(0, 2);
            const next = (p.keyDates ?? []).filter((k) => k.date >= new Date().toISOString().slice(0, 10)).sort((a, b) => a.date.localeCompare(b.date))[0];
            return (
              <div key={id} className="card tight watch-row">
                <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                  <Logo name={p.name} image={e.s?.market?.image} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 6 }}>
                      <a href={`#/proyecto/${id}`}><h3>{p.name}</h3></a>
                      <Badge tone="muted">{CATEGORY[p.category].short}</Badge>
                      {p.status.slice(0, 2).map((s) => <Badge key={s} tone={STATUS[s].tone}>{STATUS[s].label}</Badge>)}
                      <Badge tone={TIER[p.rewards.tier].tone}>{TIER[p.rewards.tier].label}</Badge>
                      {e.compat && <Badge tone={COMPAT[e.compat.result].tone}>{COMPAT[e.compat.result].label}</Badge>}
                    </div>
                    <div className="tiny faint" style={{ marginTop: 4 }}>Añadido el {fmtDate(w.addedAt)} · actualizado {relative(w.updatedAt)}</div>
                    {next && <div className="small" style={{ marginTop: 6, color: 'var(--amber)' }}><Icon name="clock" size={13} /> {next.label}: {fmtDate(next.date)}</div>}
                    {recent.map((ev) => <div key={ev.id} className="small" style={{ marginTop: 4 }}><Badge tone={EVENTTONE(ev.type)}>Nuevo</Badge> {ev.title}</div>)}
                    {editing === id ? (
                      <div style={{ marginTop: 8 }}>
                        <textarea className="input" value={draft} onChange={(x) => setDraft(x.target.value)} maxLength={5000} aria-label={`Notas de ${p.name}`} autoFocus />
                        <div className="row" style={{ marginTop: 6, justifyContent: 'flex-end' }}>
                          <button className="btn ghost sm" onClick={() => setEditing(null)}>Cancelar</button>
                          <button className="btn sm primary" onClick={() => { actions.setNotes(id, draft); setEditing(null); }}><Icon name="check" /> Guardar</button>
                        </div>
                      </div>
                    ) : (
                      <p className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap', color: w.notes ? 'var(--text-2)' : 'var(--faint)' }}>{w.notes || 'Sin notas.'}</p>
                    )}
                  </div>
                  <div className="stack" style={{ alignItems: 'flex-end', gap: 8 }}>
                    <ScoreRing value={e.score.total} confidence={e.score.confidence} />
                  </div>
                </div>
                <div className="row wrap" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                  <select className="input sm" value={w.status} aria-label={`Estado de ${p.name}`} onChange={(x) => actions.setWatch(id, x.target.value as WatchStatus)}>
                    {(Object.keys(WATCH) as WatchStatus[]).map((k) => <option key={k} value={k}>{WATCH[k].label}</option>)}
                  </select>
                  {editing !== id && <button className="btn sm" onClick={() => { setEditing(id); setDraft(w.notes); }}><Icon name="news" /> Notas</button>}
                  <button className="btn ghost sm" onClick={() => { if (confirm(`¿Quitar ${p.name} de tu watchlist? Se borrarán tus notas.`)) actions.setWatch(id, null); }}><Icon name="trash" /> Quitar</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EVENTTONE(t: string) {
  return t === 'suspicious' || t === 'site-down' || t === 'security-incident' ? 'red' : 'green';
}
