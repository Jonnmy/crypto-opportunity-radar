import type { Enriched } from '../lib/data';
import { CATEGORY, COMPAT, TIER, WATCH, OS_LABEL } from '../lib/labels';
import { usePersonal } from '../lib/store';
import { Badge, Logo, ScoreRing } from './ui';
import { LIFECYCLE, REWARD_CLASS, lifecycleOf, rewardClassOf } from '../lib/classify';
import { fmtDate } from '../lib/format';

export function ProjectCard({ e, reason }: { e: Enriched; reason?: string }) {
  const { p, s, score, compat } = e;
  const personal = usePersonal();
  const w = personal.watch[p.id];
  const cat = CATEGORY[p.category];
  const tier = TIER[p.rewards.tier];
  const lc = lifecycleOf(p);
  const rc = rewardClassOf(p);
  const high = p.security.flags.filter((f) => f.level === 'high').length;
  return (
    <a className="card pcard fade-in" href={`#/proyecto/${p.id}`}>
      <div className="pcard-head">
        <Logo name={p.name} image={s?.market?.image} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 6, marginBottom: 3 }}>
            <span className="nav-dot" style={{ background: cat.color }} />
            <span className="tiny muted">{cat.short}</span>
            {s?.market?.symbol && <span className="tiny mono faint">· {s.market.symbol}</span>}
          </div>
          <h3>{p.name}</h3>
        </div>
        <ScoreRing value={score.total} confidence={score.confidence} />
      </div>
      <p className="tagline">{p.tagline}</p>
      <div className="chips">
        <Badge tone={LIFECYCLE[lc].tone} title={LIFECYCLE[lc].help}>{LIFECYCLE[lc].label}</Badge>
        <Badge tone={REWARD_CLASS[rc].tone} title={REWARD_CLASS[rc].help}>{REWARD_CLASS[rc].short}</Badge>
        <Badge tone={tier.tone} title={tier.help}>{tier.label}</Badge>
      </div>
      <div className="facts">
        <div className="fact"><div className="fk">Windows</div><div className="fv">{OS_LABEL[p.participation.os.windows]}</div></div>
        <div className="fact"><div className="fk">Inversión</div><div className="fv">{{ none: 'Ninguna', small: 'Pequeña', large: 'Alta', license: 'Licencia', unknown: '¿?' }[p.participation.upfront]}</div></div>
        <div className="fact"><div className="fk">GPU</div><div className="fv">{{ required: 'Necesaria', optional: 'Opcional', no: 'No', unknown: '¿?' }[p.participation.gpu]}</div></div>
      </div>
      {reason && <p className="small muted">{reason}</p>}
      <div className="pcard-foot">
        {compat && <Badge tone={COMPAT[compat.result].tone} icon="monitor">{COMPAT[compat.result].label}</Badge>}
        {w && <Badge tone={WATCH[w.status].tone} icon="star">{WATCH[w.status].label}</Badge>}
        {high > 0 && <Badge tone="red" icon="shield">{high} riesgo{high > 1 ? 's' : ''} alto{high > 1 ? 's' : ''}</Badge>}
        <span className="tiny faint" style={{ marginLeft: 'auto' }} title="Fecha de la última revisión de la ficha">Verificado {fmtDate(p.reviewedAt)} · confianza {score.confidence}</span>
      </div>
    </a>
  );
}
