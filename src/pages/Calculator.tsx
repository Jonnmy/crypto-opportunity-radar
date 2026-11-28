import { useMemo, useState } from 'react';
import { useData } from '../lib/data';
import { useRoute, setQuery } from '../lib/router';
import { usePersonal } from '../lib/store';
import { calcMode, calculate, convertMoney, ratesMonthly, type Money, type RewardKind } from '../lib/calc';
import { TIER } from '../lib/labels';
import type { RewardTier } from '../lib/types';
import { fmtMoney, fmtNum, fmtPrice } from '../lib/format';
import { Icon } from '../components/Icon';
import { Badge, Notice, PageHead, Refs } from '../components/ui';

const KIND_FROM_TIER: Record<RewardTier, RewardKind> = { confirmed: 'confirmed', historical: 'historical', estimate: 'estimate', points: 'points', speculative: 'airdrop', unknown: 'estimate' };
const KIND_LABEL: Record<RewardKind, { label: string; help: string }> = {
  confirmed: { label: 'Recompensa confirmada', help: 'Pago documentado por el proyecto. Aun así, tu cantidad real depende de la demanda.' },
  historical: { label: 'Dato histórico', help: 'Pagos pasados reales; no garantizan el futuro.' },
  estimate: { label: 'Estimación', help: 'Cifra tuya o de terceros, no confirmada.' },
  points: { label: 'Puntos', help: 'Sin valor monetario: no se convierten a dinero.' },
  airdrop: { label: 'Posible airdrop', help: 'Especulativo: no se puede calcular rentabilidad.' },
};

export function Calculator() {
  const { query } = useRoute();
  // Cada proyecto empieza con valores limpios (también si cambia desde la URL o un enlace).
  return <CalculatorInner key={query.get('p') ?? ''} />;
}

function CalculatorInner() {
  const { items, byId } = useData();
  const personal = usePersonal();
  const { query } = useRoute();
  const pid = query.get('p') ?? '';
  const e = pid ? byId[pid] : undefined;
  const p = e?.p;
  const pcCur: Money = personal.pc?.currency === 'DOP' ? 'DOP' : 'USD';
  const [cur, setCur] = useState<Money>(pcCur);
  const [kwhCur, setKwhCur] = useState<Money>(pcCur);
  const [fx, setFx] = useState<number | null>(personal.pc?.fxDop ?? null);
  const [upfront, setUpfront] = useState(0);
  const [feePct, setFeePct] = useState(0);
  const [wFee, setWFee] = useState(0);
  const [wPerMonth, setWPerMonth] = useState(1);

  const [hours, setHours] = useState(24);
  const [watts, setWatts] = useState<number>(personal.pc?.watts ?? 0);
  const [kwh, setKwh] = useState<number>(personal.pc?.kwhPrice ?? 0);
  const [extra, setExtra] = useState(0);
  const [days, setDays] = useState(30);
  const [kindOverride, setKindOverride] = useState<RewardKind | null>(null);
  const [reward, setReward] = useState<number | null>(null);
  const [unit, setUnit] = useState<'token' | 'usd' | 'points'>('token');
  const [priceOverride, setPriceOverride] = useState<number | null>(null);
  const [qty, setQty] = useState<number[]>([]);

  const kind: RewardKind = kindOverride ?? (p ? KIND_FROM_TIER[p.rewards.tier] : 'estimate');
  const marketPrice = e?.s?.market?.priceUsd ?? null;
  const marketPriceCalc = marketPrice === null ? null : convertMoney(marketPrice, 'USD', cur, fx);
  const tokenPrice = priceOverride ?? marketPriceCalc;
  const kwhCalc = convertMoney(kwh, kwhCur, cur, fx);
  const fxMissing = kwhCalc === null || (marketPrice !== null && marketPriceCalc === null);
  const effUnit = kind === 'points' ? 'points' : unit;

  const out = useMemo(
    () => calculate({ hoursPerDay: hours, watts, kwhPrice: kwhCalc ?? 0, extraMonthly: extra, days, rewardKind: kind, rewardPerDay: reward, rewardUnit: effUnit, tokenPrice, upfront, feePct, withdrawalFee: wFee, withdrawalsPerMonth: wPerMonth }),
    [hours, watts, kwhCalc, extra, days, kind, reward, effUnit, tokenPrice, upfront, feePct, wFee, wPerMonth],
  );

  const pickProject = (id: string) => {
    setQuery({ p: id || null });
    setKindOverride(null);
    setPriceOverride(null);
    setReward(null);
    setQty([]);
    setUnit(byId[id]?.p.rewards.tier === 'points' ? 'points' : 'token');
  };

  const rates = p?.rewards.rates ?? [];
  const rateMonthly = rates.length ? ratesMonthly(rates, qty) : 0;
  const rateCurrency = rates.length && rates.every((r) => r.currency === rates[0].currency) ? rates[0].currency : null;

  const n = (v: string) => (v === '' ? 0 : Number(v));
  const numIn = (id: string, label: string, value: number, on: (v: number) => void, opts: { step?: string; hint?: string; max?: number } = {}) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="input" type="number" min={0} max={opts.max} step={opts.step ?? 'any'} value={Number.isFinite(value) ? value : 0} onChange={(x) => on(n(x.target.value))} />
      {opts.hint && <span className="hint">{opts.hint}</span>}
    </div>
  );

  const profitTone = out.profitPeriod === null ? 'var(--text)' : out.profitPeriod >= 0 ? 'var(--green)' : 'var(--red)';

  return (
    <div>
      <PageHead eyebrow="Costos y recompensas" title="Calculadora">
        Estima cuánto te cuesta participar y, solo cuando hay una recompensa con valor monetario, cuánto podrías recibir. Los puntos y los posibles airdrops nunca se convierten en dinero.
      </PageHead>

      <div className="grid split-aside">
        <div className="stack-lg">
          <div className="card">
            <div className="card-title"><h2><Icon name="layers" /> Proyecto</h2>{p && <Badge tone={TIER[p.rewards.tier].tone}>{TIER[p.rewards.tier].label}</Badge>}</div>
            <div className="field">
              <label htmlFor="calc-project">Proyecto (opcional)</label>
              <select id="calc-project" className="input" value={pid} onChange={(x) => pickProject(x.target.value)}>
                <option value="">Cálculo libre</option>
                {[...items].sort((a, b) => a.p.name.localeCompare(b.p.name)).map((it) => <option key={it.p.id} value={it.p.id}>{it.p.name}</option>)}
              </select>
            </div>
            {p && (
              <div className="small" style={{ marginTop: 10 }}>
                <p><strong>Qué se recibe:</strong> {p.rewards.what} <Refs ids={p.rewards.src} project={p} /></p>
                <p className="muted" style={{ marginTop: 4 }}><strong>Costos:</strong> {p.costs.powerNote}</p>
                {p.rewards.realData && <p className="muted" style={{ marginTop: 4 }}><strong>Datos reales:</strong> {p.rewards.realData}</p>}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-title"><h2><Icon name="bolt" /> Costos</h2></div>
            <div className="form-grid">
              {numIn('c-hours', 'Horas encendido por día', hours, (v) => setHours(Math.min(24, v)), { max: 24 })}
              {numIn('c-watts', 'Consumo adicional (W)', watts, setWatts, { hint: 'Lo que sube el consumo al participar. Mídelo con un enchufe medidor.' })}
              {numIn('c-kwh', `Precio del kWh (${kwhCur === 'DOP' ? 'RD$' : 'USD'})`, kwh, setKwh, { step: '0.001', hint: 'El de tu factura eléctrica' })}
              <div className="field">
                <label htmlFor="c-kwhcur">Moneda del kWh</label>
                <select id="c-kwhcur" className="input" value={kwhCur} onChange={(x) => setKwhCur(x.target.value as Money)}><option value="DOP">RD$ / kWh</option><option value="USD">USD / kWh</option></select>
              </div>
              <div className="field">
                <label htmlFor="c-cur">Mostrar resultados en</label>
                <select id="c-cur" className="input" value={cur} onChange={(x) => setCur(x.target.value as Money)}><option value="DOP">RD$</option><option value="USD">USD</option></select>
              </div>
              {(cur !== kwhCur || cur === 'DOP') && numIn('c-fx', 'Tasa: RD$ por 1 USD', fx ?? 0, (v) => setFx(v > 0 ? v : null), { step: '0.01', hint: 'Escríbela tú; la app no inventa tipos de cambio' })}
              {numIn('c-extra', `Otros gastos al mes (${cur === 'DOP' ? 'RD$' : 'USD'})`, extra, setExtra, { hint: 'Servidor, internet extra, licencias…' })}
              {numIn('c-upfront', `Inversión inicial (${cur === 'DOP' ? 'RD$' : 'USD'})`, upfront, setUpfront, { hint: 'Hardware, licencia o colateral' })}
              {numIn('c-fee', 'Comisión sobre la recompensa (%)', feePct, setFeePct, { max: 100, hint: 'Pool, plataforma o exchange' })}
              {numIn('c-wfee', `Costo por retiro (${cur === 'DOP' ? 'RD$' : 'USD'})`, wFee, setWFee, { hint: 'Gas o comisión de red' })}
              {numIn('c-wpm', 'Retiros por mes', wPerMonth, setWPerMonth)}
              {numIn('c-days', 'Periodo (días)', days, (v) => setDays(Math.max(1, Math.round(v))))}
            </div>
            {fxMissing && <div style={{ marginTop: 10 }}><Notice kind="warn">Falta la tasa RD$/USD: sin ella no se puede convertir el precio del kWh ni el del token. Escríbela arriba.</Notice></div>}
            {!fxMissing && (kwh === 0 || watts === 0) && <div style={{ marginTop: 10 }}><Notice kind="info">Con el precio del kWh o el consumo en 0 el costo eléctrico sale 0. Escribe tus datos reales (tu factura y un enchufe medidor).</Notice></div>}
          </div>

          <div className="card">
            <div className="card-title"><h2><Icon name="coin" /> Recompensa</h2></div>
            <div className="chips" role="radiogroup" aria-label="Tipo de recompensa" style={{ marginBottom: 10 }}>
              {(Object.keys(KIND_LABEL) as RewardKind[]).map((k) => (
                <button key={k} role="radio" aria-checked={kind === k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKindOverride(k)}>{KIND_LABEL[k].label}</button>
              ))}
            </div>
            <p className="small muted" style={{ marginBottom: 12 }}>{KIND_LABEL[kind].help}{p && kindOverride && kindOverride !== KIND_FROM_TIER[p.rewards.tier] && ' (cambiaste el tipo que indica la ficha)'}</p>

            {kind === 'points' || kind === 'airdrop' ? (
              <Notice kind="warn">{kind === 'points' ? 'Los puntos no tienen precio. La calculadora solo muestra tus costos: es lo que inviertes a cambio de una recompensa incierta.' : 'Un airdrop futuro no está garantizado ni tiene precio. Solo se calculan los costos.'}</Notice>
            ) : (
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="c-reward">Recompensa por día</label>
                  <input id="c-reward" className="input" type="number" min={0} step="any" placeholder="Desconocida" value={reward ?? ''} onChange={(x) => setReward(x.target.value === '' ? null : Number(x.target.value))} />
                  <span className="hint">Usa tus datos reales del panel del proyecto si ya participas.</span>
                </div>
                <div className="field">
                  <label htmlFor="c-unit">Unidad</label>
                  <select id="c-unit" className="input" value={unit} onChange={(x) => setUnit(x.target.value as 'token' | 'usd')}>
                    <option value="token">Tokens{p?.token.symbol ? ` (${p.token.symbol})` : ''}</option>
                    <option value="usd">{cur === 'USD' ? 'USD' : 'RD$'}</option>
                  </select>
                </div>
                {unit === 'token' && (
                  <div className="field">
                    <label htmlFor="c-price">Precio del token ({cur})</label>
                    <input id="c-price" className="input" type="number" min={0} step="any" placeholder={marketPrice === null ? 'Sin precio de mercado' : ''} value={tokenPrice ?? ''} onChange={(x) => setPriceOverride(x.target.value === '' ? null : Number(x.target.value))} />
                    <span className="hint">{marketPrice !== null ? `CoinGecko: ${fmtPrice(marketPrice)} USD` : 'No hay precio de mercado para este token.'}{priceOverride !== null && marketPrice !== null && <> · <button type="button" className="linklike" onClick={() => setPriceOverride(null)}>usar precio de mercado</button></>}</span>
                  </div>
                )}
              </div>
            )}

            {rates.length > 0 && kind !== 'points' && kind !== 'airdrop' && (
              <>
                <hr className="sep" />
                <h3 style={{ marginBottom: 6 }}>Ayuda con las tarifas publicadas</h3>
                <p className="tiny muted" style={{ marginBottom: 10 }}>Tarifas oficiales del proyecto <Refs ids={p!.rewards.src} project={p!} />. Lo que cobres depende de cuánto uso real reciba tu equipo, que nadie garantiza.</p>
                <div className="form-grid">
                  {rates.map((r, i) => (
                    <div key={r.label} className="field">
                      <label htmlFor={`rate-${i}`}>{r.label}: {r.value} {r.currency}/{r.per}</label>
                      <input id={`rate-${i}`} className="input" type="number" min={0} step="any" placeholder={`Cantidad de ${r.per.split('-')[0]} al mes`} value={qty[i] ?? ''} onChange={(x) => { const c = [...qty]; c[i] = n(x.target.value); setQty(c); }} />
                    </div>
                  ))}
                </div>
                {rateMonthly > 0 && (
                  <div className="row wrap" style={{ marginTop: 10 }}>
                    <span className="small">≈ <strong className="mono">{fmtNum(rateMonthly, 2)} {rateCurrency ?? 'unidades mixtas'}</strong> al mes</span>
                    {rateCurrency && (
                      <button type="button" className="btn sm" onClick={() => { setReward(Math.round((rateMonthly / 30) * 10000) / 10000); setUnit(/^USD$/i.test(rateCurrency) ? 'usd' : 'token'); if (!kindOverride) setKindOverride('estimate'); }}>
                        <Icon name="check" /> Usar como recompensa diaria (estimación)
                      </button>
                    )}
                  </div>
                )}
                {rateCurrency && !/^USD$/i.test(rateCurrency) && rateCurrency !== p?.token.symbol && <p className="tiny faint" style={{ marginTop: 6 }}>Las tarifas están en {rateCurrency}; indica su precio en el campo de precio.</p>}
              </>
            )}
          </div>
        </div>

        <aside className="stack" style={{ position: 'sticky', top: 76 }}>
          <div className="card">
            <h3 style={{ marginBottom: 4 }}>Resultado · {days} días</h3>
            <p className="tiny faint" style={{ marginBottom: 10 }}>Caso {calcMode(kind)}: {{ A: 'ingresos con respaldo documentado', B: 'tokens con recompensa estimada', C: 'solo puntos, sin valor monetario', D: 'airdrop potencial, sin valor confirmado' }[calcMode(kind)]}</p>
            <div className="kpi-line"><span className="muted">Energía</span><span className="mono">{fmtNum(out.kwhDay, 2)} kWh/día</span></div>
            <div className="kpi-line"><span className="muted">Costo por día</span><span className="mono">{fmtMoney(out.costDay, cur)}</span></div>
            <div className="kpi-line"><span className="muted">Costo por mes</span><span className="mono">{fmtMoney(out.costMonth, cur)}</span></div>
            <div className="kpi-line"><span className="muted">Costo del periodo</span><span className="mono">{fmtMoney(out.costPeriod, cur)}</span></div>
            <div className="kpi-line"><span className="muted">Recompensa del periodo</span><span className="mono">{out.rewardPeriod === null ? (kind === 'points' ? 'Sin valor monetario' : '—') : fmtMoney(out.rewardPeriod, cur)}</span></div>
            <hr className="sep" />
            {upfront > 0 && <div className="kpi-line"><span className="muted">Inversión inicial</span><span className="mono">{fmtMoney(upfront, cur)}</span></div>}
            {out.feesPeriod > 0 && <div className="kpi-line"><span className="muted">Comisiones y retiros</span><span className="mono">−{fmtMoney(out.feesPeriod, cur)}</span></div>}
            <div className="label">Resultado neto</div>
            <div className="result-big" style={{ color: profitTone }}>{out.profitPeriod === null ? 'No calculable' : fmtMoney(out.profitPeriod, cur)}</div>
            <div style={{ marginTop: 6 }}>
              {out.profitPeriod !== null && <Badge tone={out.reliable ? 'green' : 'amber'}>{out.reliable ? 'Basado en recompensa confirmada' : 'No confirmado'}</Badge>}
            </div>
            {upfront > 0 && <p className="small" style={{ marginTop: 10 }}>Recuperación de la inversión: <strong className="mono">{out.paybackDays === null ? 'no calculable' : out.paybackDays > 3650 ? 'más de 10 años' : `${out.paybackDays} días`}</strong></p>}
            {out.breakEvenTokenPrice !== null && (
              <p className="small" style={{ marginTop: 10 }}>Precio del token para cubrir costos: <strong className="mono">{fmtPrice(out.breakEvenTokenPrice, cur)}</strong></p>
            )}
            {out.notes.length > 0 && <ul className="list-dots tiny muted" style={{ marginTop: 10 }}>{out.notes.map((x) => <li key={x}>{x}</li>)}</ul>}
          </div>
          <Notice kind="info">Esto es una herramienta de cálculo, no asesoramiento financiero. No incluye impuestos ni desgaste del hardware. Las comisiones y retiros solo cuentan si los escribes.</Notice>
        </aside>
      </div>
    </div>
  );
}
