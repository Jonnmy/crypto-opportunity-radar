import { useMemo, useState } from 'react';
import { useData } from '../lib/data';
import { actions, defaultPc, usePersonal } from '../lib/store';
import { CATEGORY, COMPAT } from '../lib/labels';
import type { CompatResult } from '../lib/compat';
import type { PcSpecs } from '../lib/types';
import { Icon } from '../components/Icon';
import { Badge, Logo, Notice, PageHead, ScoreRing } from '../components/ui';
import { CompatChecks } from './ProjectDetail';

const ORDER: CompatResult[] = ['compatible', 'limited', 'hardware', 'no', 'insufficient'];
const TONE_COLOR: Record<string, string> = { green: 'var(--green)', amber: 'var(--amber)', violet: 'var(--violet)', red: 'var(--red)', muted: 'var(--line-2)' };

interface Detected { threads: number | null; memory: number | null; gpu: string | null; vendor: PcSpecs['gpuVendor']; os: PcSpecs['os'] }

function detectBrowser(): Detected {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { platform?: string } };
  let gpu: string | null = null;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  } catch {
    gpu = null;
  }
  const clean = gpu ? gpu.replace(/^ANGLE \((.*)\)$/, '$1').split(',').map((s) => s.trim()).find((s) => /nvidia|geforce|radeon|amd|intel|apple|rtx|gtx|arc/i.test(s)) ?? gpu : null;
  const g = (clean ?? '').toLowerCase();
  const vendor: PcSpecs['gpuVendor'] = /nvidia|geforce|rtx|gtx/.test(g) ? 'nvidia' : /amd|radeon/.test(g) ? 'amd' : /apple/.test(g) ? 'apple' : /intel/.test(g) ? 'intel' : '';
  const plat = (nav.userAgentData?.platform || navigator.platform || '').toLowerCase();
  const os: PcSpecs['os'] = /win/.test(plat) ? 'windows' : /mac/.test(plat) ? 'macos' : /linux/.test(plat) ? 'linux' : '';
  return { threads: navigator.hardwareConcurrency || null, memory: nav.deviceMemory ?? null, gpu: clean?.replace(/\s*\(0x[0-9a-f]+\)|Direct3D.*$|vs_\d.*$/gi, '').trim() ?? null, vendor, os };
}

export function PcPage() {
  const personal = usePersonal();
  const { items } = useData();
  const [pc, setPc] = useState<PcSpecs>(personal.pc ?? defaultPc());
  const [consent, setConsent] = useState(false);
  const [detected, setDetected] = useState<Detected | null>(null);
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const set = <K extends keyof PcSpecs>(k: K, v: PcSpecs[K]) => { setPc((x) => ({ ...x, [k]: v })); setSaved(false); };
  const num = (v: string) => (v === '' ? null : Math.max(0, Number(v)));

  const grouped = useMemo(() => {
    const m = new Map<CompatResult, typeof items>();
    for (const r of ORDER) m.set(r, []);
    for (const it of items) if (it.compat) m.get(it.compat.result)!.push(it);
    for (const l of m.values()) l.sort((a, b) => b.score.total - a.score.total);
    return m;
  }, [items]);

  const applyDetected = () => {
    if (!detected) return;
    setPc((x) => ({
      ...x,
      os: x.os || detected.os,
      threads: x.threads ?? detected.threads,
      gpu: x.gpu || detected.gpu || '',
      gpuVendor: x.gpuVendor || detected.vendor,
    }));
    setSaved(false);
  };

  const field = (label: string, k: keyof PcSpecs, opts: { type?: 'number'; placeholder?: string; hint?: string; step?: string } = {}) => (
    <div className="field">
      <label htmlFor={`pc-${k}`}>{label}</label>
      <input
        id={`pc-${k}`}
        className="input"
        type={opts.type ?? 'text'}
        inputMode={opts.type === 'number' ? 'decimal' : undefined}
        min={opts.type === 'number' ? 0 : undefined}
        step={opts.step}
        placeholder={opts.placeholder}
        value={(pc[k] ?? '') as string | number}
        onChange={(e) => set(k, (opts.type === 'number' ? num(e.target.value) : e.target.value) as never)}
      />
      {opts.hint && <span className="hint">{opts.hint}</span>}
    </div>
  );

  return (
    <div>
      <PageHead eyebrow="Compatibilidad" title="Compatibilidad con mi PC">
        Registra tu equipo y la app lo compara con los requisitos publicados de cada proyecto. Los datos se guardan solo en este navegador.
      </PageHead>

      <div className="grid split-aside" style={{ marginBottom: 18 }}>
        <form className="card" onSubmit={(e) => { e.preventDefault(); actions.setPc(pc); setSaved(true); }}>
          <div className="card-title"><h2><Icon name="monitor" /> Mi equipo</h2>{personal.pc && <Badge tone="green" icon="check">Guardado</Badge>}</div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="pc-os">Sistema operativo</label>
              <select id="pc-os" className="input" value={pc.os} onChange={(e) => set('os', e.target.value as PcSpecs['os'])}>
                <option value="">Elegir…</option><option value="windows">Windows</option><option value="linux">Linux</option><option value="macos">macOS</option>
              </select>
            </div>
            {field('Procesador', 'cpu', { placeholder: 'Ej.: Ryzen 5 5600' })}
            {field('Núcleos físicos', 'cores', { type: 'number', placeholder: '6' })}
            {field('Hilos', 'threads', { type: 'number', placeholder: '12' })}
            {field('RAM (GB)', 'ramGB', { type: 'number', placeholder: '16' })}
            <div className="field">
              <label htmlFor="pc-gpuVendor">Fabricante de GPU</label>
              <select id="pc-gpuVendor" className="input" value={pc.gpuVendor} onChange={(e) => set('gpuVendor', e.target.value as PcSpecs['gpuVendor'])}>
                <option value="">Elegir…</option><option value="nvidia">NVIDIA</option><option value="amd">AMD</option><option value="intel">Intel</option><option value="apple">Apple</option><option value="none">Sin GPU dedicada</option>
              </select>
            </div>
            {field('Modelo de GPU', 'gpu', { placeholder: 'Ej.: RTX 3060' })}
            {field('VRAM (GB)', 'vramGB', { type: 'number', placeholder: '12' })}
            {field('Disco libre (GB)', 'diskFreeGB', { type: 'number', placeholder: '500' })}
            <div className="field">
              <label htmlFor="pc-storageType">Tipo de disco</label>
              <select id="pc-storageType" className="input" value={pc.storageType} onChange={(e) => set('storageType', e.target.value as PcSpecs['storageType'])}>
                <option value="">Elegir…</option><option value="nvme">NVMe</option><option value="ssd">SSD SATA</option><option value="hdd">HDD</option>
              </select>
            </div>
            {field('Subida (Mbps)', 'uploadMbps', { type: 'number', placeholder: '50', hint: 'Mídelo en un test de velocidad' })}
            {field('Bajada (Mbps)', 'downloadMbps', { type: 'number', placeholder: '300' })}
            {field('País', 'country', { placeholder: 'Ej.: México' })}
            {field('Precio de la electricidad (por kWh)', 'kwhPrice', { type: 'number', step: '0.001', placeholder: '0.15', hint: 'Lo usa la calculadora' })}
            <div className="field">
              <label htmlFor="pc-currency">Moneda del kWh</label>
              <select id="pc-currency" className="input" value={pc.currency === 'DOP' ? 'DOP' : 'USD'} onChange={(e) => set('currency', e.target.value)}>
                <option value="DOP">RD$ (peso dominicano)</option><option value="USD">USD</option>
              </select>
            </div>
            {field('Tasa de cambio (RD$ por 1 USD)', 'fxDop', { type: 'number', step: '0.01', placeholder: 'Tu tasa del día', hint: 'Escríbela tú: la app no inventa tipos de cambio' })}
            {field('Consumo adicional al participar (W)', 'watts', { type: 'number', placeholder: '60', hint: 'Mídelo con un enchufe medidor' })}
            <div className="field">
              <label htmlFor="pc-connection">Tipo de conexión</label>
              <select id="pc-connection" className="input" value={pc.connection} onChange={(e) => set('connection', e.target.value as PcSpecs['connection'])}>
                <option value="">Elegir…</option><option value="fiber">Fibra óptica</option><option value="cable">Cable / coaxial</option><option value="dsl">DSL</option><option value="wireless">Radio / inalámbrica fija</option><option value="mobile">Datos móviles</option><option value="satellite">Satelital</option>
              </select>
            </div>
            {field('% de ancho de banda que compartirías', 'bandwidthSharePct', { type: 'number', placeholder: '30', hint: 'De tu subida disponible' })}
          </div>
          <div className="row wrap" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
            {saved && <span className="small" style={{ color: 'var(--green)' }}>Guardado. Resultados actualizados abajo.</span>}
            {personal.pc && <button type="button" className="btn ghost sm" onClick={() => { if (confirm('¿Borrar los datos de tu PC?')) { actions.setPc(null); setPc(defaultPc()); } }}><Icon name="trash" /> Borrar</button>}
            <button type="submit" className="btn primary"><Icon name="check" /> Guardar y comparar</button>
          </div>
        </form>

        <aside className="stack">
          <div className="card">
            <h3 style={{ marginBottom: 8 }}><Icon name="wand" /> Detección automática (opcional)</h3>
            <p className="small muted">Lee solo lo que el navegador ya expone: número de hilos, memoria aproximada (máx. 8 GB), modelo de GPU (WebGL) y sistema operativo. No instala nada, no ejecuta programas y no envía datos a ningún servidor.</p>
            <label className="row small" style={{ marginTop: 10, gap: 8, alignItems: 'flex-start' }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
              <span>Autorizo a esta página a leer esos datos de mi navegador.</span>
            </label>
            <button className="btn sm" style={{ marginTop: 10 }} disabled={!consent} onClick={() => setDetected(detectBrowser())}><Icon name="search" /> Detectar</button>
            {detected && (
              <div style={{ marginTop: 10 }}>
                <div className="kpi-line"><span className="muted">Sistema</span><span>{detected.os || 'No detectado'}</span></div>
                <div className="kpi-line"><span className="muted">Hilos</span><span>{detected.threads ?? 'No detectado'}</span></div>
                <div className="kpi-line"><span className="muted">Memoria</span><span>{detected.memory ? `≈ ${detected.memory} GB${detected.memory >= 8 ? ' o más' : ''}` : 'No disponible'}</span></div>
                <div className="kpi-line"><span className="muted">GPU</span><span style={{ textAlign: 'right' }}>{detected.gpu ?? 'No disponible'}</span></div>
                <p className="tiny faint" style={{ marginTop: 6 }}>La RAM real, la VRAM, el disco y la velocidad de internet no se pueden leer desde el navegador: complétalos a mano.</p>
                <button className="btn sm" style={{ marginTop: 8 }} onClick={applyDetected}><Icon name="plus" /> Rellenar campos vacíos</button>
              </div>
            )}
          </div>
          <Notice kind="info">
            Cómo ver tus datos en Windows: <strong>Administrador de tareas → Rendimiento</strong> (CPU, memoria, disco y GPU con su VRAM «memoria dedicada»).
          </Notice>
        </aside>
      </div>

      <h2 style={{ marginBottom: 4 }}>Qué puedo ejecutar con mi PC</h2>
      <p className="small muted" style={{ marginBottom: 14 }}>Comparación con los requisitos publicados en las fuentes oficiales. Si un proyecto no publica requisitos, se indica.</p>
      {!personal.pc ? (
        <Notice kind="info">Guarda los datos de tu equipo para ver los resultados.</Notice>
      ) : (
        <div className="stack-lg">
          {ORDER.map((r) => {
            const list = grouped.get(r)!;
            if (!list.length) return null;
            const meta = COMPAT[r];
            return (
              <section key={r} className="compat-group" style={{ borderLeftColor: TONE_COLOR[meta.tone] }}>
                <div className="row" style={{ marginBottom: 8 }}><Badge tone={meta.tone}>{meta.label}</Badge><span className="small muted">{list.length} proyecto{list.length > 1 ? 's' : ''}</span></div>
                <div className="stack">
                  {list.map((it) => (
                    <div key={it.p.id} className="card tight">
                      <div className="row" style={{ alignItems: 'flex-start' }}>
                        <Logo name={it.p.name} image={it.s?.market?.image} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="row wrap" style={{ gap: 6 }}>
                            <a href={`#/proyecto/${it.p.id}`}><strong>{it.p.name}</strong></a>
                            <Badge tone="muted">{CATEGORY[it.p.category].short}</Badge>
                          </div>
                          <p className="small muted" style={{ marginTop: 3 }}>{it.compat!.summary}</p>
                        </div>
                        <ScoreRing value={it.score.total} confidence={it.score.confidence} />
                      </div>
                      <button className="btn ghost sm" style={{ marginTop: 6 }} aria-expanded={open === it.p.id} onClick={() => setOpen(open === it.p.id ? null : it.p.id)}>
                        <Icon name="info" /> {open === it.p.id ? 'Ocultar detalle' : 'Ver por qué'}
                      </button>
                      {open === it.p.id && <div style={{ marginTop: 6 }}><CompatChecks checks={it.compat!.checks} /></div>}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
