import { LIFECYCLE, REWARD_CLASS, lifecycleOf, rewardClassOf, needsHardwarePurchase } from '../lib/classify';
import { useState } from 'react';
import { useData } from '../lib/data';
import { actions, usePersonal } from '../lib/store';
import { CATEGORY, COMPAT, METHOD, OS_LABEL, STATUS, TIER, WATCH } from '../lib/labels';
import { checkLinks, LINK_LABEL } from '../lib/security';
import { insights, sourceStats } from '../lib/scoring';
import type { WatchStatus } from '../lib/types';
import { fmtDate, fmtDateTime, fmtNum, fmtPrice, hostOf, relative } from '../lib/format';
import { Icon } from '../components/Icon';
import { Badge, ConfidenceBadge, Empty, ExtLink, Logo, Notice, Refs, ScoreRing, SourceItem, TriValue, Txt, Unknown } from '../components/ui';
import { EventRow } from './Alerts';

export function ProjectDetail({ id }: { id: string }) {
  const { byId, events } = useData();
  const personal = usePersonal();
  const [tab, setTab] = useState<'resumen' | 'participar' | 'recompensas' | 'puntuacion' | 'seguridad' | 'fuentes'>('resumen');
  const e = byId[id];
  if (!e) return <Empty icon="search" title="Proyecto no encontrado"><a href="#/oportunidades">Ver todas las oportunidades</a></Empty>;
  const { p, s, score, verdict, compat } = e;
  const w = personal.watch[p.id];
  const ins = insights(p, s);
  const ss = sourceStats(p);
  const projectEvents = events.filter((ev) => ev.projectId === p.id);
  const r = p.requirements;
  const pa = p.participation;

  return (
    <div className="stack-lg">
      <a href="#/oportunidades" className="small row" style={{ gap: 4 }}><Icon name="back" size={14} /> Oportunidades</a>

      <section className="card detail-hero fade-in">
        <div className="stack">
          <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
            <Logo name={p.name} image={s?.market?.image} large />
            <div style={{ minWidth: 0 }}>
              <div className="row wrap" style={{ gap: 6, marginBottom: 4 }}>
                <a href={`#/categoria/${p.category}`}><Badge tone="muted"><span className="nav-dot" style={{ background: CATEGORY[p.category].color }} />{CATEGORY[p.category].label}</Badge></a>
                {p.alsoIn.map((c) => <a key={c} href={`#/categoria/${c}`}><Badge tone="muted">{CATEGORY[c].short}</Badge></a>)}
              </div>
              <h1>{p.name}</h1>
              <p className="muted" style={{ marginTop: 4 }}>{p.tagline}</p>
            </div>
          </div>
          <div className="chips">
            {p.status.map((st) => <Badge key={st} tone={STATUS[st].tone}>{STATUS[st].label}</Badge>)}
            <Badge tone={TIER[p.rewards.tier].tone} title={TIER[p.rewards.tier].help}>{TIER[p.rewards.tier].label}</Badge>
            {compat && <Badge tone={COMPAT[compat.result].tone} icon="monitor">{COMPAT[compat.result].label}</Badge>}
          </div>
          <p className="small">{p.statusNote} <Refs ids={p.statusSrc} project={p} /></p>
          <div className="row wrap">
            <ExtLink href={p.links.website} className="btn sm"><Icon name="ext" /> Sitio oficial</ExtLink>
            {p.links.docs && <ExtLink href={p.links.docs} className="btn sm"><Icon name="news" /> Documentación</ExtLink>}
            {p.links.download && <ExtLink href={p.links.download} className="btn sm"><Icon name="download" /> Descarga oficial</ExtLink>}
            {p.links.github && <ExtLink href={p.links.github} className="btn sm ghost"><Icon name="github" /> GitHub</ExtLink>}
            {p.links.x && <ExtLink href={p.links.x} className="btn sm ghost">X</ExtLink>}
            {p.links.discord && <ExtLink href={p.links.discord} className="btn sm ghost">Discord</ExtLink>}
            {p.links.telegram && <ExtLink href={p.links.telegram} className="btn sm ghost">Telegram</ExtLink>}
          </div>
        </div>
        <div className="stack" style={{ alignItems: 'center', minWidth: 200 }}>
          <ScoreRing value={score.total} size={120} large confidence={score.confidence} />
          <ConfidenceBadge level={score.confidence} />
          <Badge tone={verdict.kind === 'investigar' ? 'green' : verdict.kind === 'vigilar' ? 'blue' : 'red'}>{verdict.label}</Badge>
          <WatchControl id={p.id} status={w?.status} />
        </div>
      </section>

      {p.security.flags.some((f) => f.level === 'high') && (
        <Notice kind="danger" icon="shield">
          <strong>Advertencias de seguridad:</strong>
          <ul className="list-dots" style={{ marginTop: 4 }}>
            {p.security.flags.filter((f) => f.level === 'high').map((f) => <li key={f.code}>{f.text} {f.src && <Refs ids={f.src} project={p} />}</li>)}
          </ul>
        </Notice>
      )}

      <div className="tabs" role="tablist">
        {([
          ['resumen', 'Resumen'], ['participar', 'Participación y requisitos'], ['recompensas', 'Recompensas y costos'],
          ['puntuacion', 'Evaluación'], ['seguridad', 'Seguridad'], ['fuentes', `Fuentes (${p.sources.length})`],
        ] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'resumen' && (
        <div className="grid split-detail">
          <div className="stack-lg">
            <div className="card">
              <h2 style={{ marginBottom: 10 }}>Qué es</h2>
              <p>{p.description}</p>
              <h3 style={{ margin: '14px 0 6px' }}>Qué haces tú</h3>
              <p>{p.whatYouDo}</p>
            </div>
            <div className="grid g2">
              <div className="card">
                <h3 style={{ marginBottom: 8, color: 'var(--green)' }}>Fortalezas</h3>
                <ul className="list-dots small">{ins.strengths.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
              <div className="card">
                <h3 style={{ marginBottom: 8, color: 'var(--amber)' }}>Debilidades</h3>
                <ul className="list-dots small">{ins.weaknesses.length ? ins.weaknesses.map((x) => <li key={x}>{x}</li>) : <li>Ninguna destacada</li>}</ul>
              </div>
            </div>
            <div className="card">
              <h3 style={{ marginBottom: 8 }}>¿Vale la pena? — {verdict.label}</h3>
              <ul className="list-dots small">{verdict.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="tiny faint" style={{ marginTop: 8 }}>La puntuación no es una predicción de rentabilidad ni garantiza recompensas.</p>
            </div>
            {compat && (
              <div className="card">
                <div className="card-title"><h3><Icon name="monitor" /> Compatibilidad con tu PC</h3><Badge tone={COMPAT[compat.result].tone}>{COMPAT[compat.result].label}</Badge></div>
                <CompatChecks checks={compat.checks} />
              </div>
            )}
            {!compat && <Notice kind="info"><a href="#/mi-pc">Registra tu PC</a> para ver si cumple los requisitos de este proyecto.</Notice>}
            <div className="card">
              <div className="card-title"><h3><Icon name="clock" /> Historial de cambios</h3></div>
              {projectEvents.length ? projectEvents.map((ev) => <EventRow key={ev.id} e={ev} hideProject />) : <p className="small muted">Sin cambios registrados todavía.</p>}
            </div>
          </div>
          <aside className="stack">
            <div className="card">
              <h3 style={{ marginBottom: 6 }}>Datos clave</h3>
              <div className="kpi-line"><span className="muted">Red</span><span>{p.chain ?? <Unknown>—</Unknown>}</span></div>
              <div className="kpi-line"><span className="muted">Token</span><span className="mono">{p.token.symbol ?? s?.market?.symbol ?? '—'}</span></div>
              <div className="kpi-line"><span className="muted">Precio</span><span className="mono">{fmtPrice(s?.market?.priceUsd)}</span></div>
              {s?.market?.change7d != null && <div className="kpi-line"><span className="muted">Variación 7 días</span><span className="mono" style={{ color: s.market.change7d >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmtNum(s.market.change7d, 1)} %</span></div>}
              <div className="kpi-line"><span className="muted">Windows</span><span>{OS_LABEL[pa.os.windows]}</span></div>
              <div className="kpi-line"><span className="muted">Fase</span><span>{LIFECYCLE[lifecycleOf(p)].label}</span></div>
              <div className="kpi-line"><span className="muted">Tipo de recompensa</span><span>{REWARD_CLASS[rewardClassOf(p)].label}</span></div>
              <div className="kpi-line"><span className="muted">¿Comprar hardware?</span><span>{needsHardwarePurchase(p) ? 'Sí, hardware dedicado o de servidor' : pa.gpu === 'required' ? 'Solo si no tienes la GPU exigida' : 'No, basta una PC normal'}</span></div>
              <div className="kpi-line"><span className="muted">Inversión inicial</span><span>{{ none: 'Ninguna', small: 'Pequeña', large: 'Alta', license: 'Licencia', unknown: 'Desconocida' }[pa.upfront]}</span></div>
              <div className="kpi-line"><span className="muted">Staking</span><span>{{ none: 'No', optional: 'Opcional', required: 'Obligatorio', unknown: 'Desconocido' }[pa.staking]}</span></div>
              {p.token.note && <p className="tiny muted" style={{ marginTop: 8 }}>{p.token.note}</p>}
            </div>
            <div className="card">
              <h3 style={{ marginBottom: 6 }}>Señales automáticas</h3>
              <div className="kpi-line"><span className="muted">Sitio oficial</span><span>{s?.site ? (s.site.ok ? <span className="tri-yes">Responde</span> : s.site.blocked ? <span className="muted">Bloquea revisiones ({s.site.status})</span> : <span className="tri-no">Sin respuesta</span>) : '—'}</span></div>
              <div className="kpi-line"><span className="muted">Último commit</span><span>{s?.github?.pushedAt ? relative(s.github.pushedAt) : '—'}</span></div>
              <div className="kpi-line"><span className="muted">Último post oficial</span><span>{s?.feed?.latestDate ? relative(s.feed.latestDate) : '—'}</span></div>
              <div className="kpi-line"><span className="muted">Token ↔ dominio</span><span>{s?.market ? (s.market.homepageMatch ? <span className="tri-yes">Coincide</span> : s.market.homepageMatch === false ? <span className="tri-no">No coincide</span> : '—') : '—'}</span></div>
              <div className="kpi-line"><span className="muted">Páginas vigiladas</span><span>{s?.watch?.length ?? 0}</span></div>
              <p className="tiny faint" style={{ marginTop: 8 }}>Revisado automáticamente {s?.site ? relative(s.site.checkedAt) : 'nunca'}.</p>
            </div>
            <div className="card">
              <h3 style={{ marginBottom: 6 }}>Fechas</h3>
              <div className="kpi-line"><span className="muted">Descubierto</span><span>{fmtDate(p.discoveredAt)}</span></div>
              <div className="kpi-line"><span className="muted">Ficha verificada</span><span>{fmtDate(p.reviewedAt)}</span></div>
              <div className="kpi-line"><span className="muted">Últ. anuncio oficial</span><span>{fmtDate(p.lastOfficialUpdate)}</span></div>
              {w && <div className="kpi-line"><span className="muted">En tu watchlist desde</span><span>{fmtDate(w.addedAt)}</span></div>}
              {(p.keyDates ?? []).map((k) => <div key={k.date + k.label} className="kpi-line"><span className="muted">{k.label}</span><span>{fmtDate(k.date)} <Refs ids={k.src} project={p} /></span></div>)}
              {!p.keyDates?.length && <p className="tiny faint" style={{ marginTop: 8 }}>No hay fechas futuras confirmadas.</p>}
            </div>
            <Notes id={p.id} />
          </aside>
        </div>
      )}

      {tab === 'participar' && (
        <div className="grid g2">
          <div className="card">
            <h2 style={{ marginBottom: 10 }}>Cómo se participa <Refs ids={pa.src} project={p} /></h2>
            <ol className="list-dots" style={{ paddingLeft: 20 }}>{pa.steps.map((x) => <li key={x}>{x}</li>)}</ol>
            <hr className="sep" />
            <div className="kv small">
              <div className="k">Forma</div><div>{pa.methods.map((m) => METHOD[m]).join(' · ')}</div>
              <div className="k">¿Hay que instalar un programa?</div><div>{pa.methods.some((m) => ['desktop-app', 'docker', 'cli', 'server'].includes(m)) ? 'Sí' : pa.methods.includes('extension') ? 'Solo una extensión de navegador' : 'No'}</div>
              <div className="k">Windows</div><div>{OS_LABEL[pa.os.windows]}</div>
              <div className="k">Linux</div><div>{OS_LABEL[pa.os.linux]}</div>
              <div className="k">macOS</div><div>{OS_LABEL[pa.os.macos]}</div>
              {pa.osNote && <><div className="k">Nota de sistemas</div><div>{pa.osNote}</div></>}
              <div className="k">¿Necesita GPU?</div><div>{{ required: 'Sí', optional: 'Opcional', no: 'No', unknown: <Unknown /> }[pa.gpu]}</div>
              <div className="k">¿Sirve una PC convencional?</div><div>{{ yes: 'Sí', limited: 'Con limitaciones', no: 'No', unknown: <Unknown /> }[pa.consumerPc]}</div>
              <div className="k">¿Equipo encendido?</div><div><TriValue v={pa.alwaysOn} yes="Sí, de forma continua" no="No" unknown="No es obligatorio / sin información" />{pa.alwaysOnNote && <div className="tiny muted">{pa.alwaysOnNote}</div>}</div>
              <div className="k">¿Internet permanente?</div><div><TriValue v={pa.internet} /></div>
              <div className="k">¿Inversión inicial?</div><div>{{ none: 'No', small: 'Pequeña', large: 'Alta', license: 'Licencia', unknown: <Unknown /> }[pa.upfront]}{pa.upfrontNote && <div className="tiny muted">{pa.upfrontNote}</div>}</div>
              <div className="k">¿Staking?</div><div>{{ none: 'No', optional: 'Opcional', required: 'Obligatorio', unknown: <Unknown /> }[pa.staking]}{pa.stakingNote && <div className="tiny muted">{pa.stakingNote}</div>}</div>
              <div className="k">¿Restricciones por país?</div><div><Txt v={pa.countries} /></div>
              <div className="k">¿KYC?</div><div>{pa.kyc ?? <Unknown>No se menciona</Unknown>}</div>
              <div className="k">¿Gratis?</div><div><TriValue v={pa.free} /></div>
              <div className="k">¿Aprobación o lista de espera?</div><div>{pa.approval ? 'Sí' : 'No'}</div>
            </div>
          </div>
          <div className="stack-lg">
            <div className="card">
              <h2 style={{ marginBottom: 10 }}>Requisitos publicados <Refs ids={r.src} project={p} /></h2>
              <div className="kv small">
                <div className="k">CPU</div><div>{r.cpuCores ? `${r.cpuCores}+ núcleos` : <Unknown>No publicado</Unknown>}</div>
                <div className="k">RAM</div><div>{r.ramGB ? `${r.ramGB >= 1 ? r.ramGB + ' GB' : Math.round(r.ramGB * 1024) + ' MB'}` : <Unknown>No publicado</Unknown>}</div>
                <div className="k">GPU</div><div>{r.gpuVendors ? r.gpuVendors.map((v) => v.toUpperCase()).join(' / ') : <Unknown>No publicado</Unknown>}</div>
                <div className="k">VRAM</div><div>{r.vramGB ? `${r.vramGB} GB` : <Unknown>No publicado</Unknown>}</div>
                <div className="k">Disco</div><div>{r.diskGB ? `${r.diskGB >= 1000 ? r.diskGB / 1000 + ' TB' : r.diskGB + ' GB'}${r.storageType ? ' · ' + r.storageType.toUpperCase() : ''}` : <Unknown>No publicado</Unknown>}</div>
                <div className="k">Subida / bajada</div><div>{r.uploadMbps || r.downloadMbps ? `${r.uploadMbps ?? '?'} / ${r.downloadMbps ?? '?'} Mbps` : <Unknown>No publicado</Unknown>}</div>
                <div className="k">IP pública / puertos</div><div><TriValue v={r.publicIp} yes="Necesaria" no="No necesaria" unknown="No publicado" /></div>
                <div className="k">Disponibilidad mínima</div><div>{r.uptimePct ? `${r.uptimePct} %` : <Unknown>No publicado</Unknown>}</div>
              </div>
              {r.gpuModels && <><hr className="sep" /><div className="label" style={{ marginBottom: 6 }}>GPUs en la lista oficial</div><div className="chips">{r.gpuModels.map((m) => <Badge key={m}>{m}</Badge>)}</div></>}
              {r.notes.length > 0 && <><hr className="sep" /><ul className="list-dots small">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul></>}
            </div>
            {p.discrepancies.length > 0 && (
              <Notice kind="warn"><strong>Contradicciones entre fuentes</strong><ul className="list-dots">{p.discrepancies.map((d) => <li key={d.text}>{d.text} <Refs ids={d.src} project={p} /></li>)}</ul>Se prioriza la documentación oficial más reciente.</Notice>
            )}
          </div>
        </div>
      )}

      {tab === 'recompensas' && (
        <div className="grid g2">
          <div className="card">
            <div className="card-title"><h2>Recompensas <Refs ids={p.rewards.src} project={p} /></h2><Badge tone={TIER[p.rewards.tier].tone}>{TIER[p.rewards.tier].label}</Badge></div>
            <p className="small muted" style={{ marginBottom: 10 }}>{TIER[p.rewards.tier].help}</p>
            <div className="kv small">
              <div className="k">Qué recibes</div><div>{p.rewards.what}</div>
              <div className="k">Activos</div><div>{p.rewards.assets.length ? p.rewards.assets.join(', ') : <Unknown />}</div>
              <div className="k">¿Sistema confirmado?</div><div><TriValue v={p.rewards.confirmed} yes="Sí, documentado" no="No: solo promesas o puntos" /></div>
              <div className="k">Cómo se calculan</div><div><Txt v={p.rewards.howCalculated} /></div>
              <div className="k">Cuándo se distribuyen</div><div><Txt v={p.rewards.distribution} /></div>
              <div className="k">Condiciones de retiro</div><div><Txt v={p.rewards.withdrawal} /></div>
              <div className="k">Datos reales de recompensas</div><div><Txt v={p.rewards.realData} /></div>
            </div>
            {p.rewards.rates.length > 0 && (
              <>
                <hr className="sep" />
                <div className="label" style={{ marginBottom: 6 }}>Tarifas publicadas</div>
                {p.rewards.rates.map((rt) => <div key={rt.label} className="kpi-line"><span>{rt.label}</span><span className="mono">{rt.value} {rt.currency} / {rt.per}</span></div>)}
              </>
            )}
            <a className="btn sm" style={{ marginTop: 14 }} href={`#/calculadora?p=${p.id}`}><Icon name="calc" /> Abrir en la calculadora</a>
          </div>
          <div className="card">
            <h2 style={{ marginBottom: 10 }}>Costos <Refs ids={p.costs.src} project={p} /></h2>
            <div className="kv small">
              <div className="k">Electricidad</div><div>{p.costs.powerNote}</div>
              <div className="k">Internet</div><div><Txt v={p.costs.bandwidth} /></div>
              <div className="k">Hardware</div><div><Txt v={p.costs.hardware} /></div>
              <div className="k">Servidores</div><div>{p.costs.servers ?? <Unknown>No aplica / sin información</Unknown>}</div>
              <div className="k">Otros</div><div>{p.costs.other ?? <Unknown>Ninguno conocido</Unknown>}</div>
            </div>
            <p className="tiny faint" style={{ marginTop: 10 }}>Ningún proyecto publica el consumo eléctrico exacto de tu equipo: mídelo o estímalo en la calculadora.</p>
          </div>
        </div>
      )}

      {tab === 'puntuacion' && (
        <div className="grid split-detail">
          <div className="card">
            <div className="card-title"><h2>Desglose de la puntuación</h2><span className="mono">{score.total}/100</span></div>
            {score.criteria.map((c) => (
              <div key={c.key} className="crit">
                <div>
                  <div style={{ fontWeight: 550 }}>{c.label}</div>
                  <div className="tiny muted">{c.reasons.join(' · ')}</div>
                </div>
                <div className="bar"><span style={{ width: `${(c.points / c.max) * 100}%` }} /></div>
                <div className="mono small" style={{ textAlign: 'right' }}>{fmtNum(c.points, 1)}/{c.max}</div>
              </div>
            ))}
          </div>
          <aside className="stack">
            <div className="card">
              <h3>Confianza: {score.confidence}</h3>
              <p className="small muted" style={{ marginTop: 6 }}>{score.confidenceNote}.</p>
              <div className="bar" style={{ marginTop: 10 }}><span style={{ width: `${(1 - score.unknownRatio) * 100}%` }} /></div>
              <p className="tiny faint" style={{ marginTop: 6 }}>Datos conocidos: {Math.round((1 - score.unknownRatio) * 100)} %</p>
            </div>
            <div className="card">
              <h3>Por qué sube o baja</h3>
              <ul className="list-dots small" style={{ marginTop: 6 }}>
                {score.criteria.filter((c) => c.points / c.max >= 0.75).map((c) => <li key={c.key}><span className="tri-yes">Suma</span> · {c.label}: {c.reasons[0]}</li>)}
                {score.criteria.filter((c) => c.points / c.max <= 0.4).map((c) => <li key={c.key}><span className="tri-no">Resta</span> · {c.label}: {c.reasons[c.reasons.length - 1] ?? 'sin datos'}</li>)}
              </ul>
            </div>
            <div className="card">
              <h3>Evidencias utilizadas</h3>
              <div className="kpi-line"><span className="muted">Fuentes de la ficha</span><span>{ss.total} ({ss.primary} oficiales o técnicas)</span></div>
              <div className="kpi-line"><span className="muted">Consulta más reciente</span><span>{ss.newestDays === null ? '—' : `hace ${ss.newestDays} días`}</span></div>
              <div className="kpi-line"><span className="muted">Consulta más antigua</span><span>{ss.oldestDays === null ? '—' : `hace ${ss.oldestDays} días`}</span></div>
              <div className="kpi-line"><span className="muted">Señales automáticas</span><span>{[s?.site && 'sitio', s?.github && 'código', s?.feed && 'blog', s?.market && 'mercado', s?.watch?.length ? 'páginas vigiladas' : null].filter(Boolean).join(', ') || 'ninguna'}</span></div>
            </div>
            <div className="card">
              <h3>Calidad no es rentabilidad</h3>
              <p className="small muted" style={{ marginTop: 6 }}>Esta puntuación mide transparencia, actividad y facilidad. No incluye cuánto podrías ganar ni si encaja con tu equipo: eso se calcula aparte.</p>
              <div className="row wrap" style={{ marginTop: 8 }}>
                {e.compat && <Badge tone={COMPAT[e.compat.result].tone} icon="monitor">Mi PC: {COMPAT[e.compat.result].label}</Badge>}
                <a className="btn sm" href={`#/calculadora?p=${p.id}`}><Icon name="calc" /> Estimar costos</a>
              </div>
            </div>
            <Notice kind="info">La utilidad y la calidad de la documentación son valoraciones del revisor, justificadas en la ficha. El resto se calcula con datos verificables y señales automáticas. La puntuación no predice rentabilidad.</Notice>
          </aside>
        </div>
      )}

      {tab === 'seguridad' && (
        <div className="grid g2">
          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <h2 style={{ marginBottom: 6 }}>Verificación de enlaces oficiales</h2>
            <p className="small muted" style={{ marginBottom: 10 }}>Comparación local con el dominio oficial de la ficha. No abre ni descarga nada. Un enlace que no coincide no es necesariamente malo, pero conviene confirmarlo en el sitio oficial.</p>
            {checkLinks(p).map((c) => (
              <div key={c.key} className="kpi-line" style={{ alignItems: 'flex-start' }}>
                <span className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <Badge tone={({ official: 'green', github: 'blue', social: 'amber', other: 'muted', risky: 'red' } as const)[c.verdict]}>{({ official: 'Oficial', github: 'GitHub', social: 'Red social', other: 'Otro dominio', risky: 'Sospechoso' } as const)[c.verdict]}</Badge>
                  <ExtLink href={c.url}>{LINK_LABEL[c.key] ?? c.key}</ExtLink>
                  <span className="mono tiny faint">{c.host}</span>
                </span>
                <span className="tiny muted" style={{ maxWidth: 420, textAlign: 'right' }}>{c.text}</span>
              </div>
            ))}
          </div>
          <div className="card">
            <h2 style={{ marginBottom: 10 }}>Riesgos</h2>
            {ins.risks.length ? ins.risks.map((x) => (
              <div key={x.text} className="row" style={{ alignItems: 'flex-start', padding: '7px 0', borderBottom: '1px dashed var(--line)' }}>
                <Badge tone={x.level === 'high' ? 'red' : x.level === 'medium' ? 'amber' : 'muted'}>{{ high: 'Alto', medium: 'Medio', low: 'Bajo' }[x.level]}</Badge>
                <span className="small">{x.text}</span>
              </div>
            )) : <p className="small muted">No se detectaron riesgos específicos en las fuentes revisadas.</p>}
          </div>
          <div className="card">
            <h2 style={{ marginBottom: 10 }}>Evaluación de seguridad</h2>
            <div className="kv small">
              <div className="k">Equipo responsable</div><div>{{ yes: 'Identificado', partial: 'Parcialmente identificado', no: 'Anónimo' }[p.evidence.team ?? 'no'] && p.evidence.team ? { yes: 'Identificado', partial: 'Parcialmente identificado', no: 'Anónimo' }[p.evidence.team] : <Unknown />}{p.evidence.teamNote && <div className="tiny muted">{p.evidence.teamNote}</div>}</div>
              <div className="k">Código fuente</div><div><TriValue v={p.evidence.openSource} yes="Abierto" no="Cerrado" /></div>
              <div className="k">Auditorías</div><div><TriValue v={p.evidence.audits} yes="Publicadas" no="No" unknown="No se encontraron" /></div>
              <div className="k">Permisos que solicita</div><div><Txt v={p.security.permissions} /></div>
              <div className="k">Datos compartidos</div><div><Txt v={p.security.dataShared} /></div>
              <div className="k">Descarga oficial</div><div>{p.links.download ? <ExtLink href={p.links.download}>{hostOf(p.links.download)}</ExtLink> : <Unknown>No aplica</Unknown>}</div>
            </div>
          </div>
          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <h3 style={{ marginBottom: 8 }}>Antes de instalar nada</h3>
            <ul className="list-dots small">
              <li>Descarga solo desde el dominio oficial ({hostOf(p.links.website)}) o su repositorio oficial. Desconfía de enlaces en anuncios, mensajes directos o vídeos.</li>
              <li>Ningún proyecto legítimo necesita tu <strong>frase semilla</strong> ni tus <strong>claves privadas</strong>. Para cobrar basta con una dirección pública.</li>
              <li>No desactives el antivirus. Si el instalador lo pide, es una señal de alarma.</li>
              <li>Usa una wallet separada con saldo mínimo para recibir recompensas.</li>
              <li>Compartir ancho de banda, disco o cómputo implica que terceros usan tus recursos y, a veces, tu IP.</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'fuentes' && (
        <div className="card">
          <div className="card-title"><h2>Fuentes que respaldan esta ficha</h2><span className="tiny muted">Verificada el {fmtDate(p.reviewedAt)}</span></div>
          <div className="stack">{p.sources.map((src) => <SourceItem key={src.id} s={src} />)}</div>
          <hr className="sep" />
          <h3 style={{ marginBottom: 8 }}>Fuentes automáticas</h3>
          <div className="stack small">
            {s?.site && <div>Sitio oficial: <ExtLink href={s.site.url}>{hostOf(s.site.url)}</ExtLink> · HTTP {s.site.status ?? '—'} · {fmtDateTime(s.site.checkedAt)}</div>}
            {s?.github && <div>GitHub: <ExtLink href={`https://github.com/${s.github.repo}`}>{s.github.repo}</ExtLink> · último push {fmtDate(s.github.pushedAt)} · ★ {fmtNum(s.github.stars, 0)}</div>}
            {s?.market && <div>Mercado: <ExtLink href={`https://www.coingecko.com/en/coins/${s.market.id}`}>CoinGecko · {s.market.id}</ExtLink> · {fmtDateTime(s.market.checkedAt)}</div>}
            {s?.feed && <div>Feed oficial: <ExtLink href={s.feed.url}>{hostOf(s.feed.url)}</ExtLink>{s.feed.latestLink && <> · último: <ExtLink href={s.feed.latestLink}>{s.feed.latestTitle}</ExtLink></>}</div>}
            {s?.watch?.map((wt) => <div key={wt.url}>Página vigilada: <ExtLink href={wt.url}>{wt.url.replace(/^https?:\/\//, '').slice(0, 70)}</ExtLink> · {wt.ok ? (wt.monitorable ? 'vigilada' : 'sin texto suficiente para vigilar') : 'sin respuesta'}{wt.changedAt && ` · cambió ${relative(wt.changedAt)}`}</div>)}
            {!s && <p className="muted">Todavía no hay señales automáticas para este proyecto.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function CompatChecks({ checks }: { checks: { label: string; status: string; text: string }[] }) {
  const icon = { ok: ['check', 'var(--green)'], warn: ['alert', 'var(--amber)'], fail: ['x', 'var(--red)'], hw: ['cpu', 'var(--violet)'], unknown: ['info', 'var(--faint)'] } as Record<string, [string, string]>;
  return (
    <div>
      {checks.map((c, i) => (
        <div key={i} className="check">
          <Icon name={icon[c.status][0]} style={{ color: icon[c.status][1] }} />
          <span className="ck-label muted">{c.label}</span>
          <span className="ck-text">{c.text}</span>
        </div>
      ))}
    </div>
  );
}

function WatchControl({ id, status }: { id: string; status?: WatchStatus }) {
  return (
    <div className="field" style={{ width: '100%' }}>
      <label htmlFor="watch-sel" className="label" style={{ textAlign: 'center' }}>Mi seguimiento</label>
      <select id="watch-sel" className="input" value={status ?? ''} onChange={(e) => actions.setWatch(id, (e.target.value || null) as WatchStatus | null)}>
        <option value="">No lo sigo</option>
        {Object.entries(WATCH).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
    </div>
  );
}

function Notes({ id }: { id: string }) {
  const personal = usePersonal();
  const saved = personal.watch[id]?.notes ?? '';
  const [text, setText] = useState(saved);
  const dirty = text !== saved;
  return (
    <div className="card">
      <h3 style={{ marginBottom: 8 }}>Mis notas</h3>
      <textarea className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Notas privadas (se guardan solo en este navegador). Nunca pegues claves ni frases semilla." maxLength={5000} aria-label="Notas personales" />
      <div className="row between" style={{ marginTop: 8 }}>
        <span className="tiny faint">{personal.watch[id] ? `Actualizado ${relative(personal.watch[id].updatedAt)}` : 'Guardar lo añade a tu watchlist'}</span>
        <button className="btn sm" disabled={!dirty} onClick={() => actions.setNotes(id, text)}><Icon name="check" /> Guardar</button>
      </div>
    </div>
  );
}
