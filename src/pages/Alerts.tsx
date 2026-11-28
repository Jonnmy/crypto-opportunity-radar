import { useMemo, useState } from 'react';
import { useData } from '../lib/data';
import { actions, usePersonal } from '../lib/store';
import { EVENT } from '../lib/labels';
import type { EventType, RadarEvent } from '../lib/types';
import { fmtDate, relative } from '../lib/format';
import { Icon } from '../components/Icon';
import { Badge, Empty, ExtLink, Notice, PageHead } from '../components/ui';

export function EventRow({ e, hideProject, read }: { e: RadarEvent; hideProject?: boolean; read?: boolean }) {
  const { byId } = useData();
  const meta = EVENT[e.type];
  const proj = e.projectId ? byId[e.projectId]?.p : null;
  return (
    <div className={`event${read === false ? ' unread' : ''}`}>
      <div className={`event-icon tone-${meta.tone}`}><Icon name={meta.icon} /></div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <Badge tone={meta.tone}>{meta.label}</Badge>
          {!e.verified && <Badge tone="amber" title="Detectado por reglas automáticas o prensa: confírmalo en la fuente oficial">Sin verificar</Badge>}
          {!hideProject && proj && <a href={`#/proyecto/${proj.id}`} className="small" style={{ fontWeight: 550 }}>{proj.name}</a>}
          <span className="tiny faint" title={e.date}>{fmtDate(e.date)} · {relative(e.date)}</span>
        </div>
        <div className="event-title" style={{ marginTop: 4 }}>{e.title}</div>
        {e.detail && <div className="small muted" style={{ marginTop: 2 }}>{e.detail}</div>}
        {e.change && (
          <div className="change-box" aria-label="Qué cambió">
            <span className="tiny faint">{e.change.field}</span>
            <div className="row wrap small" style={{ gap: 8 }}>
              <span className="change-before">{e.change.before ?? 'Sin dato previo'}</span>
              <span aria-hidden>→</span>
              <span className="change-after">{e.change.after ?? '—'}</span>
            </div>
          </div>
        )}
        {e.source && <div className="tiny" style={{ marginTop: 4 }}>Fuente: <ExtLink href={e.source.url}>{e.source.name}</ExtLink></div>}
      </div>
      {read !== undefined && (
        <button className="btn ghost sm" title={read ? 'Marcar como no leída' : 'Marcar como leída'} aria-label={read ? 'Marcar como no leída' : 'Marcar como leída'} onClick={() => (read ? actions.markUnread(e.id) : actions.markRead([e.id]))}>
          <Icon name={read ? 'eye' : 'check'} />
        </button>
      )}
    </div>
  );
}

const GROUPS: { id: string; label: string; types: EventType[] }[] = [
  { id: 'oportunidades', label: 'Oportunidades', types: ['new-project', 'new-campaign', 'testnet-open', 'registration-open', 'rewards-start', 'token-launch'] },
  { id: 'cambios', label: 'Cambios', types: ['requirements-change', 'points-change', 'status-change', 'campaign-closed'] },
  { id: 'riesgos', label: 'Riesgos', types: ['suspicious', 'security-incident', 'site-down', 'stale'] },
  { id: 'otros', label: 'Otros', types: ['site-recovered', 'press'] },
];

export function Alerts() {
  const { events } = useData();
  const personal = usePersonal();
  const [group, setGroup] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [onlyWatch, setOnlyWatch] = useState(false);
  const muted = useMemo(() => new Set(personal.settings.mutedAlertTypes), [personal.settings.mutedAlertTypes]);
  const read = useMemo(() => new Set(personal.readEvents), [personal.readEvents]);

  const list = useMemo(() => {
    let l = events.filter((e) => !muted.has(e.type));
    if (group) l = l.filter((e) => GROUPS.find((g) => g.id === group)!.types.includes(e.type));
    if (onlyUnread) l = l.filter((e) => !read.has(e.id));
    if (onlyWatch) l = l.filter((e) => e.projectId && personal.watch[e.projectId] && personal.watch[e.projectId].status !== 'discarded');
    return l;
  }, [events, group, onlyUnread, onlyWatch, read, personal.watch, muted]);

  const unread = events.filter((e) => !read.has(e.id) && !muted.has(e.type)).length;
  const risky = events.filter((e) => ['suspicious', 'security-incident'].includes(e.type));

  return (
    <div>
      <PageHead
        eyebrow="Avisos"
        title="Alertas"
        actions={unread > 0 && <button className="btn sm" onClick={() => actions.markRead(list.map((e) => e.id))}><Icon name="check" /> Marcar {list.length === events.length ? 'todas' : 'visibles'} como leídas</button>}
      >
        Cambios detectados en los proyectos: nuevas campañas, testnets, recompensas, tokens, cierres, cambios de requisitos y señales de riesgo. {unread} sin leer.
      </PageHead>

      {risky.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <Notice kind="danger" icon="shield">
            <strong>{risky.length} aviso{risky.length > 1 ? 's' : ''} de seguridad o actividad sospechosa.</strong> Revisa la fuente antes de interactuar con esos proyectos.
          </Notice>
        </div>
      )}

      <div className="row wrap" style={{ marginBottom: 12 }}>
        <div className="chips">
          <button className={`chip${!group ? ' on' : ''}`} onClick={() => setGroup('')}>Todas ({events.length})</button>
          {GROUPS.map((g) => (
            <button key={g.id} className={`chip${group === g.id ? ' on' : ''}`} onClick={() => setGroup(g.id)}>
              {g.label} ({events.filter((e) => g.types.includes(e.type)).length})
            </button>
          ))}
        </div>
        <label className="row small muted" style={{ gap: 6, marginLeft: 'auto' }}><input type="checkbox" checked={onlyUnread} onChange={(e) => setOnlyUnread(e.target.checked)} /> Solo sin leer</label>
        <label className="row small muted" style={{ gap: 6 }}><input type="checkbox" checked={onlyWatch} onChange={(e) => setOnlyWatch(e.target.checked)} /> Solo mi watchlist</label>
      </div>

      <div className="grid split-aside">
        <div className="card">
          {list.length ? list.map((e) => <EventRow key={e.id} e={e} read={read.has(e.id)} />) : <Empty icon="bell" title="No hay alertas con estos filtros" />}
        </div>
        <aside className="stack">
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>Cómo llegan las alertas</h3>
            <ul className="list-dots small">
              <li><strong>Dentro de la app:</strong> siempre. Se generan en cada recopilación (semanal y diaria ligera).</li>
              <li><strong>Telegram (opcional):</strong> si configuras <code>TELEGRAM_BOT_TOKEN</code> y <code>TELEGRAM_CHAT_ID</code> como secretos del repositorio, cada ejecución envía un resumen de las novedades.</li>
              <li><strong>Correo (opcional):</strong> GitHub te avisa por correo cuando una ejecución falla; para recibir los resúmenes por correo, usa Telegram o activa las notificaciones del repositorio (ver README).</li>
            </ul>
            <p className="tiny faint" style={{ marginTop: 8 }}>Las alertas «sin verificar» vienen de reglas automáticas o de la prensa. Confírmalas en la fuente oficial.</p>
          </div>
          <div className="card">
            <h3 style={{ marginBottom: 4 }}>Tipos de alerta</h3>
            <p className="tiny faint" style={{ marginBottom: 8 }}>Desmarca los que no quieras ver: dejan de aparecer en la lista y de contar como no leídos. Se guarda en este navegador. Para Telegram se configura en <code>data/sources.json</code>.</p>
            <div className="stack" style={{ gap: 4 }}>
              {(Object.keys(EVENT) as EventType[]).map((t) => (
                <div key={t} className="row between small"><label className="row" style={{ gap: 6, cursor: 'pointer' }}><input type="checkbox" checked={!muted.has(t)} onChange={() => actions.toggleAlertType(t)} aria-label={`Mostrar alertas de tipo ${EVENT[t].label}`} /><Icon name={EVENT[t].icon} size={14} /> {EVENT[t].label}</label><span className="mono faint">{events.filter((e) => e.type === t).length}</span></div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
