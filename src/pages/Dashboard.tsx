import { useMemo } from 'react';
import { useData, type Enriched } from '../lib/data';
import { usePersonal } from '../lib/store';
import { CATEGORY, CATEGORY_ORDER, COMPAT, EVENT } from '../lib/labels';
import { daysAgo, fmtDate, fmtDateTime, relative } from '../lib/format';
import { Icon } from '../components/Icon';
import { investmentOf, rewardClassOf, lifecycleOf } from '../lib/classify';
import { Badge, Empty, Logo, Notice, ScoreRing } from '../components/ui';

const DAY = 86400000;

export function Dashboard() {
  const { items, discoveries, events, radar, loading, error } = useData();
  const personal = usePersonal();
  const now = Date.now();
  const ref = radar?.generatedAt ? new Date(radar.generatedAt).getTime() : now;

  const newCands = useMemo(
    () => (discoveries?.candidates ?? []).filter((c) => !c.baseline && ref - new Date(c.firstSeen).getTime() <= 7 * DAY && personal.candidateMarks[c.key] !== 'dismissed'),
    [discoveries, ref, personal.candidateMarks],
  );
  const weekEvents = events.filter((e) => e.type !== 'press' && ref - new Date(e.date).getTime() <= 7 * DAY);
  const newProjects = items.filter((e) => (daysAgo(e.p.discoveredAt, now) ?? 99) <= 7);
  const testnets = items.filter((e) => e.p.status.includes('testnet') && !e.p.status.includes('suspended'));
  const confirmed = items.filter((e) => e.p.rewards.tier === 'confirmed');
  const compatible = items.filter((e) => e.compat && (e.compat.result === 'compatible' || e.compat.result === 'limited'));
  const following = Object.entries(personal.watch).filter(([, w]) => w.status !== 'discarded');
  const ending = items.flatMap((e) => (e.p.keyDates ?? []).filter((k) => k.kind === 'end' && (daysAgo(k.date, now) === 0 || new Date(k.date).getTime() > now) && new Date(k.date).getTime() - now < 60 * DAY).map((k) => ({ e, k })));
  const review = items.filter((e) => needsReview(e, events, now));

  const quick = useMemo(() => {
    const win = items.filter((e) => e.p.participation.os.windows === 'yes' && lifecycleOf(e.p) !== 'closed');
    const fits = personal.pc ? items.filter((e) => e.compat?.result === 'compatible' || e.compat?.result === 'limited') : null;
    const free = items.filter((e) => investmentOf(e.p) === 'none' && lifecycleOf(e.p) !== 'closed');
    const paying = items.filter((e) => rewardClassOf(e.p) === 'verified-income' && lifecycleOf(e.p) !== 'closed');
    const pts = items.filter((e) => rewardClassOf(e.p) === 'points-only' && lifecycleOf(e.p) !== 'closed');
    const worth = items.filter((e) => e.verdict.kind === 'investigar');
    const watched = new Set(Object.keys(personal.watch).filter((id) => personal.watch[id].status !== 'discarded'));
    const since = Date.now() - 30 * DAY;
    const changed = events.filter((ev) => ev.projectId && watched.has(ev.projectId) && Date.parse(ev.date) >= since && ev.type !== 'press');
    const risky = items.filter((e) => lifecycleOf(e.p) === 'closed' || e.p.security.flags.some((f) => f.level === 'high') || events.some((ev) => ev.projectId === e.p.id && ['stale', 'site-down', 'suspicious'].includes(ev.type) && Date.parse(ev.date) >= Date.now() - 60 * DAY));
    const fresh = (discoveries?.candidates ?? []).filter((c) => !c.baseline && Date.now() - Date.parse(c.firstSeen) < 30 * DAY && personal.candidateMarks[c.key] !== 'dismissed');
    return [
      { q: '¿Qué proyectos nuevos aparecieron?', n: fresh.length, d: 'Candidatos sin verificar, últimos 30 días', href: '#/nuevos' },
      { q: fits ? '¿Cuáles corren en mi PC?' : '¿Cuáles funcionan en Windows?', n: fits ? fits.length : win.length, d: fits ? 'Compatibles o con limitaciones' : 'Registra tu PC para afinar', href: fits ? '#/oportunidades?orden=compat' : '#/oportunidades?windows=1' },
      { q: '¿Cuáles no piden inversión?', n: free.length, d: 'Sin licencia, staking ni hardware', href: '#/oportunidades?inv=none' },
      { q: '¿Cuáles pagan de verdad?', n: paying.length, d: 'Pagos documentados con tarifas o datos', href: '#/oportunidades?cobro=verified-income' },
      { q: '¿Cuáles solo dan puntos?', n: pts.length, d: 'Sin valor monetario confirmado', href: '#/oportunidades?cobro=points-only' },
      { q: '¿Cuáles merecen mi tiempo?', n: worth.length, d: 'Puntuación alta y confianza suficiente', href: '#/oportunidades?min=62' },
      { q: '¿Qué cambió en mi watchlist?', n: changed.length, d: 'Alertas de los últimos 30 días', href: '#/watchlist' },
      { q: '¿Cuáles tienen riesgos o abandono?', n: risky.length, d: 'Cerrados, riesgos altos o señales recientes', href: '#/alertas' },
    ];
  }, [items, events, discoveries, personal.pc, personal.watch, personal.candidateMarks]);

  const shortlist = useMemo(() => {
    const rank = (e: Enriched) =>
      e.score.total +
      (e.verdict.kind === 'investigar' ? 15 : e.verdict.kind === 'descartar' ? -40 : 0) +
      (e.compat ? [12, 5, -10, -25, -5][COMPAT[e.compat.result].rank] : e.p.participation.consumerPc === 'yes' ? 6 : 0) +
      (e.score.confidence === 'bajo' ? -12 : 0) +
      (personal.watch[e.p.id]?.status === 'discarded' ? -100 : 0);
    return [...items].sort((a, b) => rank(b) - rank(a)).slice(0, 5);
  }, [items, personal.watch]);

  const tiles = [
    { k: 'Proyectos verificados', v: items.length, d: 'Fichas con fuentes oficiales', icon: 'layers', href: '#/oportunidades', accent: 'var(--blue)' },
    { k: 'Nuevos esta semana', v: newCands.length + newProjects.length, d: `${newCands.length} candidatos · ${newProjects.length} fichas nuevas`, icon: 'spark', href: '#/nuevos', accent: 'var(--green)' },
    { k: 'Testnets activas', v: testnets.length, d: 'Sin contar las pausadas', icon: 'flask', href: '#/oportunidades?estado=testnet', accent: 'var(--violet)' },
    { k: 'Recompensas confirmadas', v: confirmed.length, d: 'Pagan hoy y lo documentan', icon: 'coin', href: '#/oportunidades?recompensa=confirmed', accent: 'var(--green)' },
    { k: 'Compatibles con mi PC', v: personal.pc ? compatible.length : '—', d: personal.pc ? 'Incluye «con limitaciones»' : 'Registra tu PC', icon: 'monitor', href: '#/mi-pc', accent: 'var(--cyan)' },
    { k: 'Siguiendo', v: following.length, d: 'En tu watchlist', icon: 'star', href: '#/watchlist', accent: 'var(--amber)' },
    { k: 'Campañas por finalizar', v: ending.length, d: 'Solo fechas confirmadas (60 días)', icon: 'clock', href: '#/alertas', accent: 'var(--orange)' },
    { k: 'Requieren revisión', v: review.length, d: 'Ficha antigua, sitio caído o alerta', icon: 'alert', href: '#/alertas', accent: 'var(--red)' },
  ];

  return (
    <div className="stack-lg">
      <section className="radar-hero fade-in">
        <div className="stack">
          <div className="eyebrow">Radar semanal</div>
          <h1 style={{ fontSize: 28 }}>¿Qué merece tu tiempo, tu PC y tu atención esta semana?</h1>
          <p className="muted" style={{ maxWidth: 640 }}>
            {items.length} proyectos verificados con fuentes oficiales, {newCands.length} candidatos nuevos sin verificar y {weekEvents.length} cambios detectados en los últimos 7 días.
          </p>
          <div className="row wrap" style={{ marginTop: 4 }}>
            <Badge tone={radar?.run?.ok ? 'green' : 'amber'} icon="refresh">
              {radar?.generatedAt ? `Última recopilación: ${fmtDateTime(radar.generatedAt)}` : 'Sin recopilación todavía'}
            </Badge>
            {radar?.run && !radar.run.ok && <Badge tone="amber">Algunas fuentes fallaron</Badge>}
            {!personal.pc && <a className="btn sm primary" href="#/mi-pc"><Icon name="monitor" /> Registrar mi PC</a>}
            <a className="btn sm" href="#/nuevos"><Icon name="spark" /> Ver novedades</a>
          </div>
        </div>
        <RadarSweep items={items} />
      </section>

      {error && <Notice kind="warn">{error}</Notice>}

      <section className="grid g4">
        {tiles.map((t) => (
          <a key={t.k} href={t.href} className="card stat fade-in" style={{ ['--accent' as string]: t.accent, color: 'inherit' }}>
            <div className="k"><Icon name={t.icon} style={{ color: t.accent }} /> {t.k}</div>
            <div className="v">{loading && t.v === 0 ? '…' : t.v}</div>
            <div className="d">{t.d}</div>
          </a>
        ))}
      </section>

      <section className="card" aria-labelledby="quick-h">
        <div className="card-title"><h2 id="quick-h"><Icon name="search" /> Respuestas rápidas</h2></div>
        <div className="quick-grid">
          {quick.map((q) => (
            <a key={q.q} href={q.href} className="quick">
              <span className="quick-n">{q.n}</span>
              <span className="quick-q">{q.q}</span>
              <span className="tiny faint">{q.d}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="grid split-wide">
        <div className="card">
          <div className="card-title">
            <h2><Icon name="wand" /> Oportunidades que deberías investigar</h2>
            <a href="#/oportunidades" className="small">Ver todas</a>
          </div>
          <p className="small muted" style={{ marginTop: -6, marginBottom: 10 }}>
            Ordenadas por compatibilidad{personal.pc ? ' con tu PC' : ''}, transparencia, facilidad y calidad de la información. No predicen ganancias.
          </p>
          <div className="stack" style={{ gap: 0 }}>
            {shortlist.map((e, i) => (
              <a key={e.p.id} href={`#/proyecto/${e.p.id}`} className="row" style={{ padding: '11px 0', borderBottom: i < 4 ? '1px solid var(--line)' : 0, color: 'inherit', alignItems: 'flex-start' }}>
                <span className="mono faint" style={{ width: 18, paddingTop: 10 }}>{i + 1}</span>
                <Logo name={e.p.name} image={e.s?.market?.image} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <strong style={{ fontWeight: 600 }}>{e.p.name}</strong>
                    <Badge tone={e.verdict.kind === 'investigar' ? 'green' : e.verdict.kind === 'vigilar' ? 'blue' : 'red'}>{e.verdict.label}</Badge>
                    {e.compat && <Badge tone={COMPAT[e.compat.result].tone}>{COMPAT[e.compat.result].label}</Badge>}
                  </div>
                  <div className="small muted" style={{ marginTop: 3 }}>{e.verdict.reasons.join(' ')}</div>
                </div>
                <ScoreRing value={e.score.total} size={42} confidence={e.score.confidence} />
              </a>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            <h2><Icon name="spark" /> Descubiertos esta semana</h2>
            <a href="#/nuevos" className="small">Abrir</a>
          </div>
          {newCands.length + weekEvents.length === 0 ? (
            <Empty icon="spark" title="Sin novedades en la última recopilación">El recolector compara cada semana contra la ejecución anterior.</Empty>
          ) : (
            <div className="stack" style={{ gap: 0 }}>
              {weekEvents.slice(0, 5).map((ev) => (
                <a key={ev.id} href={ev.projectId ? `#/proyecto/${ev.projectId}` : '#/alertas'} style={{ padding: '9px 0', borderBottom: '1px solid var(--line)', color: 'inherit' }}>
                  <div className="row wrap" style={{ gap: 6 }}>
                    <Badge tone={EVENT[ev.type].tone} icon={EVENT[ev.type].icon}>{EVENT[ev.type].label}</Badge>
                    {!ev.verified && <span className="tiny faint">sin verificar</span>}
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>{ev.title}</div>
                </a>
              ))}
              {newCands.slice(0, 6).map((c) => (
                <a key={c.key} href={`#/nuevos?q=${encodeURIComponent(c.name)}`} style={{ padding: '9px 0', borderBottom: '1px solid var(--line)', color: 'inherit' }}>
                  <div className="row" style={{ gap: 6 }}>
                    <Badge tone="green" icon="spark">Candidato nuevo</Badge>
                    <span className="tiny faint">{c.sourceName}</span>
                  </div>
                  <div className="small" style={{ marginTop: 4 }}>{c.name}</div>
                </a>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid g2">
        <div className="card">
          <div className="card-title"><h2><Icon name="chart" /> Proyectos por categoría</h2></div>
          <CategoryBars items={items} />
        </div>
        <div className="card">
          <div className="card-title">
            <h2><Icon name="shield" /> Requieren revisión</h2>
            <a href="#/alertas" className="small">Alertas</a>
          </div>
          {review.length ? (
            <div className="stack" style={{ gap: 0 }}>
              {review.slice(0, 6).map((e) => (
                <a key={e.p.id} href={`#/proyecto/${e.p.id}`} className="row" style={{ padding: '9px 0', borderBottom: '1px solid var(--line)', color: 'inherit' }}>
                  <Logo name={e.p.name} image={e.s?.market?.image} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 550 }}>{e.p.name}</div>
                    <div className="tiny muted">{reviewReason(e, events, now)}</div>
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <Empty icon="check" title="Nada pendiente de revisión" />
          )}
          {ending.length > 0 && (
            <>
              <hr className="sep" />
              <h3 style={{ marginBottom: 8 }}>Próximos cierres confirmados</h3>
              {ending.map(({ e, k }) => (
                <div key={e.p.id + k.date} className="small">{fmtDate(k.date)} — {e.p.name}: {k.label}</div>
              ))}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function needsReview(e: Enriched, events: ReturnType<typeof useData>['events'], now: number) {
  return reviewReason(e, events, now) !== '';
}

function reviewReason(e: Enriched, events: ReturnType<typeof useData>['events'], now: number): string {
  if (e.s?.site && !e.s.site.ok && !e.s.site.blocked) return 'El sitio oficial no respondió en la última revisión';
  const recent = events.find((ev) => ev.projectId === e.p.id && ['security-incident', 'suspicious', 'requirements-change', 'token-launch', 'status-change', 'stale'].includes(ev.type) && now - new Date(ev.date).getTime() < 30 * DAY);
  if (recent) return `${EVENT[recent.type].label} (${relative(recent.date, now)})`;
  if ((daysAgo(e.p.reviewedAt, now) ?? 0) > 45) return `Ficha revisada ${relative(e.p.reviewedAt, now)}`;
  if (e.s?.market?.homepageMatch === false) return 'La ficha de mercado enlaza a otro dominio';
  return '';
}

function CategoryBars({ items }: { items: Enriched[] }) {
  const rows = CATEGORY_ORDER.map((c) => ({ c, n: items.filter((e) => e.p.category === c || e.p.alsoIn.includes(c)).length })).filter((r) => r.n > 0);
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {rows.map(({ c, n }) => (
        <a key={c} href={`#/categoria/${c}`} className="row" style={{ color: 'inherit', gap: 12 }}>
          <span className="small" style={{ width: 150, flex: 'none' }}>{CATEGORY[c].label}</span>
          <div className="bar" style={{ flex: 1 }}>
            <span style={{ width: `${(n / max) * 100}%`, background: CATEGORY[c].color }} />
          </div>
          <span className="mono small" style={{ width: 24, textAlign: 'right' }}>{n}</span>
        </a>
      ))}
      <p className="tiny faint">Un proyecto puede aparecer en varias categorías.</p>
    </div>
  );
}

function RadarSweep({ items }: { items: Enriched[] }) {
  // Cada punto es un proyecto: distancia al centro = 100 − puntuación; ángulo según categoría.
  const cats = CATEGORY_ORDER;
  return (
    <div className="sweep" aria-hidden="true">
      <svg viewBox="0 0 170 170">
        <defs>
          <radialGradient id="sw" cx="0" cy="0" r="1">
            <stop offset="0" stopColor="rgba(52,211,153,.35)" />
            <stop offset="1" stopColor="rgba(52,211,153,0)" />
          </radialGradient>
        </defs>
        {[78, 56, 34].map((r) => <circle key={r} cx="85" cy="85" r={r} fill="none" stroke="#1f2a3c" />)}
        <line x1="85" y1="5" x2="85" y2="165" stroke="#18212f" />
        <line x1="5" y1="85" x2="165" y2="85" stroke="#18212f" />
        <g className="arm">
          <path d="M85 85 L85 7 A78 78 0 0 1 140 30 Z" fill="url(#sw)" opacity=".55" />
          <line x1="85" y1="85" x2="85" y2="7" stroke="#34d399" strokeWidth="1.5" />
        </g>
        {items.map((e, i) => {
          const ci = cats.indexOf(e.p.category);
          const ang = ((ci + (i % 3) * 0.28) / cats.length) * Math.PI * 2;
          const dist = 10 + ((100 - e.score.total) / 100) * 66;
          const x = 85 + Math.cos(ang) * dist;
          const y = 85 + Math.sin(ang) * dist;
          return <circle key={e.p.id} cx={x} cy={y} r={2.6} fill={CATEGORY[e.p.category].color} opacity={0.9} />;
        })}
      </svg>
    </div>
  );
}
