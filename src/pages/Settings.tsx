import { useRef, useState } from 'react';
import { useData, detectRepo, curated } from '../lib/data';
import { actions, usePersonal } from '../lib/store';
import { fmtDateTime, relative } from '../lib/format';
import { Icon } from '../components/Icon';
import { Badge, ExtLink, Notice, PageHead } from '../components/ui';

const TRIGGER: Record<string, string> = { 'github:schedule': 'Programada (GitHub Actions)', 'github:workflow_dispatch': 'Manual en GitHub', local: 'Manual (terminal)', 'local-inicial': 'Primera recopilación (local)',  schedule: 'Programada (semanal)', 'schedule-light': 'Programada (diaria ligera)', workflow_dispatch: 'Manual en GitHub', push: 'Tras un cambio', 'local-ui': 'Manual desde la app', manual: 'Manual (terminal)' };

export function Settings() {
  const { radar, runs, reload, local, loading } = useData();
  const personal = usePersonal();
  const [repo, setRepo] = useState(personal.settings.repo);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const detected = detectRepo(personal.settings.repo);
  const last = radar?.run;

  const exportBackup = () => {
    const blob = new Blob([actions.exportBackup()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `crypto-radar-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importBackup = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2_000_000) return setMsg({ ok: false, text: 'El archivo es demasiado grande para ser un respaldo.' });
    const r = actions.importBackup(await f.text());
    setMsg({ ok: r.ok, text: r.message });
    if (file.current) file.current.value = '';
  };

  return (
    <div>
      <PageHead eyebrow="Sistema" title="Configuración">Actualización de datos, fuentes, respaldos y seguridad.</PageHead>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="stack-lg">
          <div className="card">
            <div className="card-title"><h2><Icon name="refresh" /> Actualización de datos</h2>{last && <Badge tone={last.ok ? 'green' : 'amber'}>{last.ok ? 'Última ejecución correcta' : 'Última ejecución con errores'}</Badge>}</div>
            <div className="kpi-line"><span className="muted">Última recopilación</span><span>{radar?.generatedAt ? `${fmtDateTime(radar.generatedAt)} (${relative(radar.generatedAt)})` : 'Nunca'}</span></div>
            <div className="kpi-line"><span className="muted">Origen</span><span>{last ? TRIGGER[last.trigger] ?? last.trigger : '—'}</span></div>
            <div className="kpi-line"><span className="muted">Fichas verificadas</span><span>{curated.projects.length} (revisadas a mano el {curated.updatedAt})</span></div>
            <div className="kpi-line"><span className="muted">Programación</span><span>Semanal completa (lunes) + diaria ligera</span></div>

            <hr className="sep" />
            {local.available ? (
              <div className="stack">
                <p className="small">La app corre en tu PC: puedes lanzar la recopilación completa ahora. Tarda entre 3 y 7 minutos por los límites de las APIs públicas.</p>
                <div className="row wrap">
                  <button className="btn primary" disabled={local.running} onClick={() => void local.run()}>
                    <Icon name="refresh" className={local.running ? 'spin' : undefined} /> {local.running ? 'Recopilando…' : 'Actualizar ahora'}
                  </button>
                  <button className="btn" disabled={loading} onClick={() => void reload()}><Icon name="download" /> Recargar datos</button>
                </div>
                {local.lastResult && <Notice kind={/error|falló|No se pudo/i.test(local.lastResult) ? 'warn' : 'ok'}>{local.lastResult}</Notice>}
              </div>
            ) : (
              <div className="stack">
                <p className="small">Esta copia es estática (por ejemplo, GitHub Pages): la recopilación la hace GitHub Actions. Para lanzarla ya, abre el flujo y pulsa <strong>Run workflow</strong>; cuando termine, recarga los datos.</p>
                <div className="row wrap">
                  {detected ? (
                    <ExtLink className="btn primary" href={`https://github.com/${detected}/actions/workflows/radar.yml`}><Icon name="github" /> Ejecutar en GitHub Actions</ExtLink>
                  ) : (
                    <span className="small muted">Indica tu repositorio abajo para enlazar el flujo.</span>
                  )}
                  <button className="btn" disabled={loading} onClick={() => void reload()}><Icon name="download" /> Recargar datos</button>
                </div>
                <p className="tiny faint">En tu PC: <code>npm run collect</code>, o <code>npm start</code> para tener el botón «Actualizar ahora».</p>
              </div>
            )}
            <hr className="sep" />
            <form className="field" onSubmit={(e) => { e.preventDefault(); const v = repo.trim(); if (!v || /^[\w.-]+\/[\w.-]+$/.test(v)) { actions.setRepo(v); setMsg({ ok: true, text: v ? `Repositorio guardado: ${v}` : 'Repositorio borrado.' }); } else setMsg({ ok: false, text: 'Formato: usuario/repositorio' }); }}>
              <label htmlFor="repo">Repositorio de GitHub (usuario/repositorio)</label>
              <div className="row">
                <input id="repo" className="input" placeholder={detected ?? 'usuario/crypto-radar'} value={repo} onChange={(e) => setRepo(e.target.value)} />
                <button className="btn" type="submit">Guardar</button>
              </div>
              <span className="hint">Solo para el enlace a Actions. {detected && !personal.settings.repo ? `Detectado: ${detected}` : ''}</span>
            </form>
          </div>

          <div className="card">
            <div className="card-title"><h2><Icon name="layers" /> Fuentes en la última ejecución</h2></div>
            {last?.sources.length ? last.sources.map((s) => (
              <div key={s.id} className="kpi-line">
                <span className="row" style={{ gap: 6 }}><Icon name={s.ok ? 'check' : 'alert'} size={14} style={{ color: s.ok ? 'var(--green)' : 'var(--red)' }} /> {s.name}</span>
                <span className="small muted" title={s.error ?? ''}>{s.ok ? `${s.items} elementos · ${(s.ms / 1000).toFixed(1)} s` : s.error?.slice(0, 60) ?? 'Error'}</span>
              </div>
            )) : <p className="small muted">Sin ejecuciones todavía.</p>}
          </div>

          <div className="card">
            <div className="card-title"><h2><Icon name="clock" /> Historial de actualizaciones</h2></div>
            {runs?.runs.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Fecha</th><th>Origen</th><th>Estado</th><th>Nuevos candidatos</th><th>Nuevas alertas</th></tr></thead>
                  <tbody>
                    {runs.runs.map((r) => (
                      <tr key={r.startedAt}>
                        <td className="small">{fmtDateTime(r.startedAt)}</td>
                        <td className="small muted">{TRIGGER[r.trigger] ?? r.trigger}</td>
                        <td>{r.ok ? <Badge tone="green">OK</Badge> : <Badge tone="amber" title={r.errors.join('\n')}>{r.errors.length} error(es)</Badge>}</td>
                        <td className="mono">{r.newCandidates}</td>
                        <td className="mono">{r.newEvents}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="small muted">Sin historial todavía.</p>}
          </div>
        </div>

        <div className="stack-lg">
          <div className="card">
            <div className="card-title"><h2><Icon name="db" /> Mis datos y respaldos</h2></div>
            <p className="small muted">Tu watchlist, notas, datos de PC y alertas leídas se guardan solo en este navegador (localStorage). Nada se envía a ningún servidor.</p>
            <div className="kpi-line"><span className="muted">Proyectos en seguimiento</span><span>{Object.keys(personal.watch).length}</span></div>
            <div className="kpi-line"><span className="muted">PC registrada</span><span>{personal.pc ? 'Sí' : 'No'}</span></div>
            <div className="kpi-line"><span className="muted">Candidatos marcados</span><span>{Object.keys(personal.candidateMarks).length}</span></div>
            <div className="row wrap" style={{ marginTop: 12 }}>
              <button className="btn" onClick={exportBackup}><Icon name="download" /> Exportar respaldo</button>
              <button className="btn" onClick={() => file.current?.click()}><Icon name="upload" /> Importar respaldo</button>
              <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void importBackup(e.target.files?.[0])} />
              <button className="btn danger" onClick={() => { if (confirm('¿Borrar todos tus datos personales de este navegador? No se puede deshacer (salvo que tengas un respaldo).')) { actions.reset(); setMsg({ ok: true, text: 'Datos personales borrados.' }); } }}><Icon name="trash" /> Borrar mis datos</button>
            </div>
            {msg && <div style={{ marginTop: 10 }}><Notice kind={msg.ok ? 'ok' : 'warn'}>{msg.text}</Notice></div>}
          </div>

          <div className="card">
            <div className="card-title"><h2><Icon name="shield" /> Seguridad</h2></div>
            <p className="small" style={{ marginBottom: 8 }}>Esta aplicación <strong>nunca</strong>:</p>
            <ul className="list-dots small">
              <li>pide frases semilla, claves privadas ni contraseñas de wallets;</li>
              <li>guarda credenciales (los respaldos importados se filtran y descartan esos campos);</li>
              <li>se conecta a una wallet ni firma transacciones;</li>
              <li>instala programas, ejecuta nodos o scripts de terceros, ni descarga archivos automáticamente.</li>
            </ul>
            <p className="small muted" style={{ marginTop: 8 }}>Solo enlaza a sitios y descargas oficiales. Las claves de API (GitHub, CoinGecko, Telegram) viven en variables de entorno o secretos del repositorio, nunca en el navegador.</p>
          </div>

          <div className="card">
            <div className="card-title"><h2><Icon name="bell" /> Notificaciones externas (opcional)</h2></div>
            <p className="small muted">La app funciona sin ellas. Para recibir un resumen por Telegram en cada ejecución, añade los secretos <code>TELEGRAM_BOT_TOKEN</code> y <code>TELEGRAM_CHAT_ID</code> en GitHub → Settings → Secrets and variables → Actions. Instrucciones en el README.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
