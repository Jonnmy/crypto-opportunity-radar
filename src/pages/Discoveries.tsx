import { useMemo, useState } from 'react';
import { useData, curated } from '../lib/data';
import { useRoute, setQuery } from '../lib/router';
import { actions, usePersonal } from '../lib/store';
import { CATEGORY, EVENT } from '../lib/labels';
import type { Candidate, EventType } from '../lib/types';
import { fmtDate, fmtPrice, norm, relative } from '../lib/format';
import { Icon } from '../components/Icon';
import { Badge, Empty, ExtLink, Logo, Notice, PageHead } from '../components/ui';
import { EventRow } from './Alerts';

const CHANGE_TYPES: EventType[] = ['testnet-open', 'new-campaign', 'rewards-start', 'token-launch', 'campaign-closed', 'registration-open', 'status-change', 'points-change'];
const SOURCE_LABEL: Record<Candidate['source'], string> = { coingecko: 'CoinGecko', github: 'GitHub', news: 'Prensa', feed: 'Blog oficial', defillama: 'DefiLlama' };

export function Discoveries() {
  const { discoveries, events, radar } = useData();
  const personal = usePersonal();
  const { query } = useRoute();
  const tab = query.get('tab') ?? 'candidatos';
  const q = query.get('q') ?? '';
  const [source, setSource] = useState<string>('');
  const [showDismissed, setShowDismissed] = useState(false);
  const ref = discoveries?.generatedAt ? new Date(discoveries.generatedAt).getTime() : Date.now();

  const candidates = useMemo(() => {
    let list = (discoveries?.candidates ?? []).filter((c) => !c.baseline);
    if (source) list = list.filter((c) => c.source === source);
    if (q) list = list.filter((c) => norm(`${c.name} ${c.evidence}`).includes(norm(q)));
    if (!showDismissed) list = list.filter((c) => personal.candidateMarks[c.key] !== 'dismissed');
    return list.sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || (b.extra?.published as string ?? '').localeCompare(a.extra?.published as string ?? ''));
  }, [discoveries, source, q, showDismissed, personal.candidateMarks]);

  const market = useMemo(() => {
    let list = (discoveries?.candidates ?? []).filter((c) => c.source === 'coingecko');
    if (q) list = list.filter((c) => norm(`${c.name} ${c.extra?.symbol ?? ''}`).includes(norm(q)));
    return list.sort((a, b) => (Number(a.extra?.rank) || 99999) - (Number(b.extra?.rank) || 99999));
  }, [discoveries, q]);

  const changes = events.filter((e) => CHANGE_TYPES.includes(e.type));
  const counts = CHANGE_TYPES.map((t) => ({ t, n: changes.filter((e) => e.type === t).length }));
  const isNew = (c: Candidate) => ref - new Date(c.firstSeen).getTime() <= 7 * 86400000;

  return (
    <div>
      <PageHead eyebrow="Descubrimiento" title="Nuevos descubrimientos">
        Lo que el recolector encontró en CoinGecko, GitHub y la prensa, y los cambios detectados en proyectos que ya sigues.
        Los candidatos <strong>no están verificados</strong>: revísalos antes de dedicarles tiempo.
      </PageHead>

      <div className="tabs" role="tablist">
        {[
          ['candidatos', `Candidatos (${(discoveries?.candidates ?? []).filter((c) => !c.baseline).length})`],
          ['cambios', `Cambios en proyectos (${changes.length})`],
          ['mercado', `Índice DePIN de mercado (${market.length})`],
          ['descartados', `Revisados y descartados (${curated.excluded.length})`],
        ].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`tab${tab === k ? ' on' : ''}`} onClick={() => setQuery({ tab: k === 'candidatos' ? null : k })}>{l}</button>
        ))}
      </div>

      {tab === 'candidatos' && (
        <div className="grid split-aside">
          <div className="stack">
            <div className="row wrap">
              <div className="chips">
                {['', 'news', 'github', 'defillama', 'coingecko'].map((s) => (
                  <button key={s} className={`chip${source === s ? ' on' : ''}`} onClick={() => setSource(s)}>{s ? SOURCE_LABEL[s as Candidate['source']] : 'Todas las fuentes'}</button>
                ))}
              </div>
              <label className="row small muted" style={{ marginLeft: 'auto', gap: 6 }}>
                <input type="checkbox" checked={showDismissed} onChange={(e) => setShowDismissed(e.target.checked)} /> Mostrar descartados
              </label>
            </div>
            {q && <div className="row small">Filtrando por «{q}» <button className="btn ghost sm" onClick={() => setQuery({ q: null })}><Icon name="x" /> Quitar</button></div>}
            {candidates.length ? candidates.map((c) => (
              <div key={c.key} className="card tight fade-in">
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <Logo name={c.name} image={(c.extra?.image as string) ?? null} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row wrap" style={{ gap: 6 }}>
                      {isNew(c) && <Badge tone="green" icon="spark">Nuevo</Badge>}
                      <Badge tone="muted">{SOURCE_LABEL[c.source]}</Badge>
                      {c.guessCategory && <Badge tone="violet">¿{CATEGORY[c.guessCategory].short}?</Badge>}
                      {personal.candidateMarks[c.key] === 'investigate' && <Badge tone="blue" icon="eye">Para investigar</Badge>}
                      <span className="tiny faint">{c.sourceName} · detectado {relative(c.firstSeen)}{c.extra?.published ? ` · publicado ${fmtDate(String(c.extra.published))}` : ''}</span>
                    </div>
                    <h3 style={{ marginTop: 6, wordBreak: 'break-word' }}><ExtLink href={c.url}>{c.name}</ExtLink></h3>
                    <p className="small muted" style={{ marginTop: 4 }}>{c.evidence}</p>
                    {c.warnings.map((w) => <p key={w} className="tiny" style={{ color: 'var(--amber)', marginTop: 4 }}>⚠ {w}</p>)}
                  </div>
                </div>
                <div className="row wrap" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
                  <button className="btn sm" onClick={() => actions.markCandidate(c.key, personal.candidateMarks[c.key] === 'investigate' ? null : 'investigate')}>
                    <Icon name="eye" /> {personal.candidateMarks[c.key] === 'investigate' ? 'Quitar marca' : 'Investigar'}
                  </button>
                  <button className="btn sm ghost" onClick={() => actions.markCandidate(c.key, personal.candidateMarks[c.key] === 'dismissed' ? null : 'dismissed')}>
                    <Icon name="x" /> {personal.candidateMarks[c.key] === 'dismissed' ? 'Restaurar' : 'Descartar'}
                  </button>
                </div>
              </div>
            )) : <Empty icon="spark" title="No hay candidatos con estos filtros">La próxima recopilación buscará de nuevo en todas las fuentes.</Empty>}
          </div>
          <aside className="stack">
            <div className="card">
              <h3 style={{ marginBottom: 8 }}>Cómo verificar un candidato</h3>
              <ol className="list-dots small" style={{ paddingLeft: 18 }}>
                <li>Encuentra el <strong>sitio oficial</strong> y su documentación (no te fíes de enlaces de redes o anuncios).</li>
                <li>Comprueba quién está detrás, si el código es abierto y si hay auditorías.</li>
                <li>Lee cómo se participa y qué se paga realmente. ¿Puntos o pagos confirmados?</li>
                <li>Revisa requisitos de hardware y si funciona en Windows.</li>
                <li>Desconfía si pide tu frase semilla, claves privadas o desactivar el antivirus.</li>
                <li>Si pasa el filtro, añádelo a <code>data/projects.json</code> con sus fuentes (ver README).</li>
              </ol>
            </div>
            <div className="card">
              <h3 style={{ marginBottom: 8 }}>Tipos de novedad</h3>
              <div className="stack small" style={{ gap: 6 }}>
                <div className="row between"><span>Proyecto nuevo detectado</span><span className="mono">{(discoveries?.candidates ?? []).filter((c) => !c.baseline && isNew(c)).length}</span></div>
                {counts.map(({ t, n }) => (
                  <div key={t} className="row between"><span>{EVENT[t].label}</span><span className="mono">{n}</span></div>
                ))}
              </div>
              <p className="tiny faint" style={{ marginTop: 10 }}>Última búsqueda: {radar?.generatedAt ? relative(radar.generatedAt) : 'nunca'}.</p>
            </div>
          </aside>
        </div>
      )}

      {tab === 'cambios' && (
        <div className="card">
          <Notice kind="info">Cambios en proyectos seguidos: nuevas campañas, testnets, recompensas, tokens y cierres. Los eventos «sin verificar» vienen de reglas automáticas o de la prensa.</Notice>
          <div style={{ marginTop: 10 }}>
            {changes.length ? changes.map((e) => <EventRow key={e.id} e={e} />) : <Empty title="Todavía no hay cambios registrados" />}
          </div>
        </div>
      )}

      {tab === 'mercado' && (
        <div className="stack">
          <Notice kind="warn">
            Tokens de la categoría DePIN de CoinGecko que no están en tus fichas verificadas. <strong>Cotizar no significa que se pueda participar con una PC</strong>; úsalo como índice para investigar.
            {discoveries?.baselineAt && <> Línea base tomada el {fmtDate(discoveries.baselineAt)}: los tokens que aparezcan después se marcarán como nuevos.</>}
          </Notice>
          {market.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Proyecto</th><th>Token</th><th>Precio</th><th>Detectado</th><th></th></tr></thead>
                <tbody>
                  {market.slice(0, 250).map((c) => (
                    <tr key={c.key}>
                      <td className="mono faint">{c.extra?.rank ?? '—'}</td>
                      <td><div className="row"><Logo name={c.name} image={(c.extra?.image as string) ?? null} />{c.name} {!c.baseline && isNew(c) && <Badge tone="green">Nuevo</Badge>}</div></td>
                      <td className="mono">{String(c.extra?.symbol ?? '')}</td>
                      <td className="mono">{fmtPrice(c.extra?.priceUsd as number | null)}</td>
                      <td className="small muted">{fmtDate(c.firstSeen)}</td>
                      <td><ExtLink href={c.url} className="small">CoinGecko <Icon name="ext" size={12} /></ExtLink></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="Sin datos de mercado todavía" />}
        </div>
      )}

      {tab === 'descartados' && (
        <div className="stack">
          <Notice kind="info">Proyectos revisados que no se incluyeron porque no hay un programa de participación verificable en sus fuentes oficiales.</Notice>
          {curated.excluded.map((x) => (
            <div key={x.id} className="card tight">
              <div className="row between wrap">
                <h3>{x.name}</h3>
                <span className="tiny faint">Revisado el {fmtDate(x.reviewedAt)}</span>
              </div>
              <p className="small" style={{ marginTop: 6 }}>{x.reason}</p>
              <div className="row wrap" style={{ marginTop: 8 }}>
                {x.src.map((s) => <ExtLink key={s.id} href={s.url} className="small">{s.title} <Icon name="ext" size={12} /></ExtLink>)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
