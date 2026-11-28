import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { Project, Source, Tri } from '../lib/types';
import { hostOf } from '../lib/format';

type Tone = 'green' | 'blue' | 'violet' | 'amber' | 'red' | 'muted';

export function Badge({ tone = 'muted', icon, children, title }: { tone?: Tone; icon?: string; children: ReactNode; title?: string }) {
  return (
    <span className={`badge tone-${tone}`} title={title}>
      {icon && <Icon name={icon} />}
      {children}
    </span>
  );
}

export function ScoreRing({ value, size = 46, confidence, large }: { value: number; size?: number; confidence?: string; large?: boolean }) {
  const stroke = large ? 9 : 4.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 70 ? 'var(--green)' : value >= 50 ? 'var(--blue)' : value >= 35 ? 'var(--amber)' : 'var(--red)';
  return (
    <div className={`ring${large ? ' lg' : ''}`} style={{ width: size, height: size }} title={`Puntuación ${value}/100${confidence ? ` · confianza ${confidence}` : ''}`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * value) / 100} ${c}`} />
      </svg>
      <div className="rv">
        <div>
          {value}
          {large && <small>de 100</small>}
        </div>
      </div>
    </div>
  );
}

export function ConfidenceBadge({ level }: { level: 'alto' | 'medio' | 'bajo' }) {
  const tone = level === 'alto' ? 'green' : level === 'medio' ? 'blue' : 'amber';
  return <Badge tone={tone} title="Confianza de la evaluación según los datos disponibles">Confianza {level}</Badge>;
}

export function TriValue({ v, yes = 'Sí', no = 'No', unknown = 'No hay información pública suficiente' }: { v: Tri | undefined; yes?: string; no?: string; unknown?: string }) {
  if (v === true) return <span className="tri-yes">{yes}</span>;
  if (v === false) return <span className="tri-no">{no}</span>;
  return <span className="tri-unk">{unknown}</span>;
}

export function Unknown({ children = 'No hay información pública suficiente' }: { children?: ReactNode }) {
  return <span className="tri-unk">{children}</span>;
}

export function Txt({ v }: { v: string | null | undefined }) {
  return v ? <>{v}</> : <Unknown />;
}

/** Referencias [s1] que enlazan a la fuente citada. */
export function Refs({ ids, project }: { ids: string[] | undefined; project: Project }) {
  if (!ids?.length) return null;
  return (
    <>
      {ids.map((id) => {
        const s = project.sources.find((x) => x.id === id);
        if (!s) return null;
        return (
          <a key={id} className="src-ref" href={s.url} target="_blank" rel="noopener noreferrer" title={`${s.title} — consultado ${s.consulted}`}>
            {id}
          </a>
        );
      })}
    </>
  );
}

export function SourceItem({ s }: { s: Source }) {
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <span className="src-ref" style={{ marginLeft: 0, marginTop: 3 }}>{s.id}</span>
      <div style={{ minWidth: 0 }}>
        <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
        <div className="tiny faint">
          {hostOf(s.url)} · {{ official: 'Sitio oficial', docs: 'Documentación oficial', github: 'GitHub', market: 'Datos de mercado', press: 'Prensa', other: 'Otra' }[s.kind]} · consultado {s.consulted}
        </div>
      </div>
    </div>
  );
}

export function Logo({ name, image, large }: { name: string; image?: string | null; large?: boolean }) {
  const initials = name.replace(/\(.*\)/, '').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className={`logo${large ? ' lg' : ''}`} aria-hidden="true">
      {image ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} /> : initials}
    </div>
  );
}

export function Empty({ icon = 'info', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <div style={{ color: 'var(--text-2)', fontWeight: 550 }}>{title}</div>
      {children && <div className="small" style={{ marginTop: 6 }}>{children}</div>}
    </div>
  );
}

export function Notice({ kind = 'info', children, icon }: { kind?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode; icon?: string }) {
  return (
    <div className={`notice ${kind}`}>
      <Icon name={icon ?? (kind === 'danger' || kind === 'warn' ? 'alert' : kind === 'ok' ? 'check' : 'info')} />
      <div>{children}</div>
    </div>
  );
}

export function ExtLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

export function PageHead({ eyebrow, title, children, actions }: { eyebrow?: string; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}
