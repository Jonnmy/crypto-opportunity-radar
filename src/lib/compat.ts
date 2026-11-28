// Compatibilidad entre la PC registrada y los requisitos publicados de cada proyecto.
// Solo compara con requisitos que tienen fuente; lo desconocido se marca como desconocido.
import type { PcSpecs, Project } from './types';

export type CompatResult = 'compatible' | 'limited' | 'hardware' | 'no' | 'insufficient';
export type CheckStatus = 'ok' | 'warn' | 'fail' | 'hw' | 'unknown';

export interface CompatCheck {
  label: string;
  status: CheckStatus;
  text: string;
}

export interface Compat {
  result: CompatResult;
  checks: CompatCheck[];
  summary: string;
}

const normGpu = (s: string) => s.toLowerCase().replace(/nvidia|geforce|amd|radeon|apple|graphics|laptop gpu/g, '').replace(/[^a-z0-9]/g, '');

export function gpuMatchesModel(userGpu: string, model: string): boolean {
  const u = normGpu(userGpu);
  const m = normGpu(model);
  if (!u || !m) return false;
  // Coincidencia por inclusión: «RTX 3060 Ti» acepta la entrada «RTX 3060» (variante igual o superior).
  return u.includes(m);
}

function cmp(label: string, need: number | null, have: number | null, unit: string): CompatCheck | null {
  if (need === null) return null;
  if (have === null) return { label, status: 'unknown', text: `Requiere ${need} ${unit}; no indicaste el tuyo.` };
  if (have >= need) return { label, status: 'ok', text: `Tienes ${have} ${unit} (mínimo ${need}).` };
  return { label, status: 'fail', text: `Tienes ${have} ${unit} y el mínimo publicado es ${need} ${unit}.` };
}

export function checkCompat(p: Project, pc: PcSpecs): Compat {
  const checks: CompatCheck[] = [];
  const pa = p.participation;
  const r = p.requirements;

  // Sistema operativo
  if (pc.os) {
    const v = pa.os[pc.os];
    const osName = { windows: 'Windows', linux: 'Linux', macos: 'macOS' }[pc.os];
    if (v === 'yes') checks.push({ label: 'Sistema operativo', status: 'ok', text: `Hay versión para ${osName}.` });
    else if (v === 'wsl') checks.push({ label: 'Sistema operativo', status: 'warn', text: 'En Windows funciona solo con WSL 2 (Linux dentro de Windows).' });
    else if (v === 'vm') checks.push({ label: 'Sistema operativo', status: 'warn', text: `En ${osName} solo funciona dentro de una máquina virtual.` });
    else if (v === 'no') checks.push({ label: 'Sistema operativo', status: 'fail', text: `No hay versión para ${osName}${pa.os.linux === 'yes' && pc.os !== 'linux' ? '; necesitarías Linux nativo (por ejemplo, arranque dual)' : ''}.` });
    else checks.push({ label: 'Sistema operativo', status: 'unknown', text: `No consta si funciona en ${osName}.` });
  } else checks.push({ label: 'Sistema operativo', status: 'unknown', text: 'No indicaste tu sistema operativo.' });

  // Tipo de equipo
  if (pa.consumerPc === 'no') checks.push({ label: 'Tipo de equipo', status: 'hw', text: 'Está pensado para servidores dedicados, no para una PC de escritorio.' });
  if (pa.methods.length === 1 && pa.methods[0] === 'hardware') checks.push({ label: 'Hardware', status: 'hw', text: 'Necesita un dispositivo dedicado del proyecto.' });

  // GPU
  const hasGpu = pc.gpuVendor && pc.gpuVendor !== 'none';
  if (pa.gpu === 'required') {
    if (!pc.gpuVendor) checks.push({ label: 'GPU', status: 'unknown', text: 'Requiere GPU; no indicaste la tuya.' });
    else if (!hasGpu) checks.push({ label: 'GPU', status: 'hw', text: `Necesitas una GPU${r.gpuVendors ? ' ' + r.gpuVendors.map((v) => v.toUpperCase()).join(' o ') : ''}.` });
    else if (r.gpuVendors && !r.gpuVendors.includes(pc.gpuVendor)) checks.push({ label: 'GPU', status: 'fail', text: `Tu GPU es ${pc.gpuVendor.toUpperCase()} y solo se admiten ${r.gpuVendors.map((v) => v.toUpperCase()).join(' o ')}.` });
    else if (r.gpuModels?.length && pc.gpu) {
      const ok = r.gpuModels.some((m) => gpuMatchesModel(pc.gpu, m));
      checks.push(ok
        ? { label: 'GPU', status: 'ok', text: `«${pc.gpu}» aparece en la lista oficial de GPUs.` }
        : { label: 'GPU', status: 'warn', text: `«${pc.gpu}» no aparece en la lista oficial de GPUs (${r.gpuModels.slice(0, 4).join(', ')}…). Confírmalo en la documentación.` });
    } else checks.push({ label: 'GPU', status: 'ok', text: 'Tienes una GPU del fabricante admitido.' });
    const v = cmp('VRAM', r.vramGB, pc.vramGB, 'GB de VRAM');
    if (v) checks.push(v.status === 'fail' ? { ...v, text: 'La GPU no cumple el requisito mínimo de VRAM publicado en la documentación oficial. ' + v.text } : v);
  } else if (pa.gpu === 'optional') {
    checks.push(hasGpu ? { label: 'GPU', status: 'ok', text: 'GPU opcional: la tuya puede habilitar más tareas.' } : { label: 'GPU', status: 'ok', text: 'Funciona sin GPU (es opcional).' });
  } else if (pa.gpu === 'unknown') {
    checks.push({ label: 'GPU', status: 'unknown', text: 'Depende del caso (por ejemplo, de la subred elegida).' });
  }

  for (const c of [
    cmp('Núcleos de CPU', r.cpuCores, pc.cores, 'núcleos'),
    cmp('RAM', r.ramGB, pc.ramGB, 'GB'),
    cmp('Disco libre', r.diskGB, pc.diskFreeGB, 'GB'),
    cmp('Subida', r.uploadMbps, pc.uploadMbps, 'Mbps'),
    cmp('Bajada', r.downloadMbps, pc.downloadMbps, 'Mbps'),
  ]) if (c) checks.push(c);

  if (r.storageType && r.storageType !== 'hdd' && pc.storageType) {
    const rank = { hdd: 0, ssd: 1, nvme: 2 } as const;
    if (rank[pc.storageType] >= rank[r.storageType]) checks.push({ label: 'Tipo de disco', status: 'ok', text: `Tu disco ${pc.storageType.toUpperCase()} cumple (${r.storageType.toUpperCase()}).` });
    else checks.push({ label: 'Tipo de disco', status: pc.storageType === 'hdd' ? 'fail' : 'warn', text: `Se pide ${r.storageType.toUpperCase()} y tienes ${pc.storageType.toUpperCase()}.` });
  }

  const sharesBandwidth = p.category === 'bandwidth' || p.alsoIn.includes('bandwidth');
  if (sharesBandwidth && pc.connection === 'mobile') checks.push({ label: 'Conexión', status: 'warn', text: 'Compartir ancho de banda por datos móviles gasta tu plan de datos y suele estar excluido por los proyectos.' });
  if (sharesBandwidth && pc.connection === 'satellite') checks.push({ label: 'Conexión', status: 'warn', text: 'La latencia satelital y los topes de datos suelen hacer inviable compartir ancho de banda.' });
  if (sharesBandwidth && pc.uploadMbps !== null && pc.bandwidthSharePct) {
    const share = Math.round(((pc.uploadMbps * pc.bandwidthSharePct) / 100) * 10) / 10;
    if (r.uploadMbps === null) checks.push({ label: 'Ancho de banda a compartir', status: 'ok', text: `Compartirías ≈ ${share} Mbps de subida (${pc.bandwidthSharePct} % de ${pc.uploadMbps}). El proyecto no publica un mínimo.` });
    else if (share < r.uploadMbps) checks.push({ label: 'Ancho de banda a compartir', status: 'warn', text: `Compartirías ≈ ${share} Mbps y el proyecto pide ${r.uploadMbps} Mbps de subida: sube el porcentaje o tendrás menos tareas.` });
  }
  if (r.publicIp === true) checks.push({ label: 'Red', status: 'warn', text: 'Necesitas abrir puertos o tener IP pública; con CGNAT puede no funcionar.' });
  if (r.uptimePct) checks.push({ label: 'Disponibilidad', status: 'warn', text: `Exige ${r.uptimePct} % de tiempo en línea: la PC debe quedar encendida casi siempre.` });
  if (pa.upfront === 'license') checks.push({ label: 'Inversión', status: 'warn', text: `Tu PC puede servir, pero ${pa.upfrontNote ?? 'necesitas una licencia de pago'}` });
  else if (pa.upfront === 'large') checks.push({ label: 'Inversión', status: 'warn', text: pa.upfrontNote ?? 'Requiere inversión importante.' });
  if (pa.staking === 'required') checks.push({ label: 'Staking', status: 'warn', text: pa.stakingNote ?? 'Exige staking o colateral.' });
  if (pa.countries) checks.push({ label: 'País', status: 'warn', text: `Revisa restricciones${pc.country ? ` para ${pc.country}` : ''}: ${pa.countries}` });
  if (pa.approval) checks.push({ label: 'Acceso', status: 'warn', text: 'Requiere aprobación o lista de espera.' });

  // Resultado
  const has = (s: CheckStatus) => checks.some((c) => c.status === s);
  const hardReqKnown = [r.cpuCores, r.ramGB, r.diskGB, r.uploadMbps, r.downloadMbps, r.vramGB].some((x) => x !== null) || !!r.gpuModels?.length;
  const osCheck = checks[0];
  let result: CompatResult;
  if (has('fail')) result = 'no';
  else if (has('hw')) result = 'hardware';
  else if (osCheck.status === 'unknown' || (!hardReqKnown && pa.consumerPc === 'unknown')) result = 'insufficient';
  else if (has('warn') || pa.consumerPc === 'limited') result = 'limited';
  else result = 'compatible';

  const fails = checks.filter((c) => c.status === 'fail' || c.status === 'hw');
  const summary =
    result === 'compatible' ? (hardReqKnown ? 'Cumple los requisitos publicados.' : 'Funciona en una PC normal; el proyecto no publica requisitos mínimos.')
      : result === 'limited' ? checks.filter((c) => c.status === 'warn').map((c) => c.text).slice(0, 2).join(' ')
        : result === 'insufficient' ? 'No hay información pública suficiente para confirmarlo.'
          : fails.map((c) => c.text).slice(0, 2).join(' ');
  return { result, checks, summary };
}
