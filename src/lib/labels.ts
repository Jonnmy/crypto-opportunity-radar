import type { CategoryId, EventType, Method, OsSupport, RewardTier, StatusId, WatchStatus } from './types';

export const CATEGORY: Record<CategoryId, { label: string; short: string; path: string; color: string; blurb: string; evaluate: string[] }> = {
  bandwidth: {
    label: 'Bandwidth Sharing', short: 'Ancho de banda', path: 'bandwidth', color: 'var(--green)',
    blurb: 'Apps que usan tu conexión a internet para dar servicio a terceros (datos web, VPN, proxy, CDN).',
    evaluate: ['App para Windows', 'Consumo de internet', 'Uso de CPU y RAM', 'Equipo encendido', 'Restricciones por país', 'Modelo de recompensas', 'Privacidad: tu IP transporta tráfico ajeno'],
  },
  gpu: {
    label: 'GPU / Compute', short: 'GPU', path: 'gpu', color: 'var(--violet)',
    blurb: 'Redes que alquilan la capacidad de tu tarjeta gráfica para IA, render o video.',
    evaluate: ['GPU y VRAM compatibles', 'Drivers', 'Consumo eléctrico', 'Disponibilidad real de trabajos', 'Modelo de pago', 'Costos operativos'],
  },
  cpu: {
    label: 'CPU / Computing', short: 'CPU', path: 'cpu', color: 'var(--blue)',
    blurb: 'Cómputo distribuido con el procesador: tareas en sandbox, máquinas virtuales o investigación científica.',
    evaluate: ['Núcleos e hilos', 'RAM', 'Uso prolongado y temperatura', 'Sistemas operativos', 'Recompensas'],
  },
  'ai-data': {
    label: 'AI / Data Networks', short: 'IA y datos', path: 'ai-data', color: 'var(--cyan)',
    blurb: 'Redes que recompensan entrenamiento, inferencia o aporte de datos para inteligencia artificial.',
    evaluate: ['Qué tarea realizas de verdad', 'Qué recibes a cambio', 'Hardware exigido', 'Coste de entrada'],
  },
  storage: {
    label: 'Storage Networks', short: 'Almacenamiento', path: 'storage', color: 'var(--amber)',
    blurb: 'Comparte espacio de disco a cambio de pagos por TB almacenado o servido.',
    evaluate: ['Espacio requerido', 'Tipo y velocidad del disco', 'Ancho de banda', 'Disponibilidad mínima', 'Electricidad y mantenimiento', 'Colateral'],
  },
  nodes: {
    label: 'Nodes / Validators', short: 'Nodos', path: 'nodes', color: 'var(--pink)',
    blurb: 'Nodos, relés, orquestadores y proveedores de infraestructura.',
    evaluate: ['¿Requiere capital o staking?', '¿Se puede ejecutar sin inversión?', '¿Recompensas confirmadas?', '¿Hardware especializado?'],
  },
  testnets: {
    label: 'Testnets / Points', short: 'Testnets y puntos', path: 'testnets', color: 'var(--orange)',
    blurb: 'Programas sin token o con incentivos en puntos. Alto riesgo de que nunca haya pago.',
    evaluate: ['Estado de la testnet', 'Sistema de puntos', 'Costes de participar', 'Actividad del proyecto', 'Riesgo de no recibir nada'],
  },
  mining: {
    label: 'Minería', short: 'Minería', path: 'mining', color: 'var(--yellow, #e3b341)',
    blurb: 'Minería tradicional (PoW) y alternativas: prueba de investigación, de espacio o de trabajo útil con equipo propio.',
    evaluate: ['Hashrate y eficiencia del equipo', 'Consumo eléctrico frente al precio del kWh', 'Dificultad y recompensa por bloque', 'Hardware necesario (CPU, GPU o ASIC)', 'Pools y comisiones', 'Retiro y liquidez'],
  },
  other: {
    label: 'Otras oportunidades', short: 'Otras', path: 'other', color: 'var(--muted)',
    blurb: 'Modelos de participación que no encajan en las categorías anteriores.',
    evaluate: ['Qué aportas', 'Qué recibes', 'Riesgos'],
  },
};

export const CATEGORY_ORDER: CategoryId[] = ['bandwidth', 'gpu', 'cpu', 'ai-data', 'storage', 'nodes', 'testnets', 'mining', 'other'];

export const STATUS: Record<StatusId, { label: string; tone: 'green' | 'blue' | 'violet' | 'amber' | 'red' | 'muted' }> = {
  upcoming: { label: 'Upcoming', tone: 'muted' },
  waitlist: { label: 'Waitlist', tone: 'amber' },
  testnet: { label: 'Testnet activa', tone: 'violet' },
  mainnet: { label: 'Mainnet activa', tone: 'blue' },
  points: { label: 'Points disponibles', tone: 'amber' },
  rewards: { label: 'Rewards disponibles', tone: 'green' },
  token: { label: 'Token lanzado', tone: 'blue' },
  ended: { label: 'Campaña finalizada', tone: 'muted' },
  suspended: { label: 'Suspendido', tone: 'red' },
  inactive: { label: 'Inactivo', tone: 'red' },
  discontinued: { label: 'Descontinuado', tone: 'red' },
};

export const TIER: Record<RewardTier, { label: string; help: string; tone: 'green' | 'blue' | 'amber' | 'red' | 'muted' | 'violet' }> = {
  confirmed: { label: 'Recompensa confirmada', help: 'El proyecto paga hoy y lo documenta.', tone: 'green' },
  historical: { label: 'Recompensa histórica', help: 'Hubo pagos documentados, pero no hay garantía actual.', tone: 'blue' },
  estimate: { label: 'Estimación', help: 'Solo hay estimaciones; no son pagos confirmados.', tone: 'violet' },
  points: { label: 'Puntos sin valor confirmado', help: 'Los puntos no tienen valor monetario confirmado.', tone: 'amber' },
  speculative: { label: 'Posible airdrop / sorteo', help: 'Recompensa futura o aleatoria, sin garantía.', tone: 'red' },
  unknown: { label: 'Sin información pública', help: 'No hay información pública suficiente.', tone: 'muted' },
};

export const METHOD: Record<Method, string> = {
  'desktop-app': 'App de escritorio', extension: 'Extensión de navegador', docker: 'Docker', cli: 'Línea de comandos',
  server: 'Servidor Linux', hardware: 'Hardware dedicado', mobile: 'App móvil',
};

export const OS_LABEL: Record<OsSupport, string> = { yes: 'Sí', no: 'No', wsl: 'Con WSL 2', vm: 'En máquina virtual', unknown: 'Sin información' };

export const WATCH: Record<WatchStatus, { label: string; tone: 'green' | 'blue' | 'violet' | 'amber' | 'red' | 'muted' }> = {
  interested: { label: 'Me interesa', tone: 'blue' },
  researching: { label: 'Investigando', tone: 'violet' },
  'pending-signup': { label: 'Pendiente de registrarme', tone: 'amber' },
  participating: { label: 'Participando', tone: 'green' },
  paused: { label: 'Pausado', tone: 'muted' },
  discarded: { label: 'Descartado', tone: 'red' },
};

export const EVENT: Record<EventType, { label: string; tone: 'green' | 'blue' | 'violet' | 'amber' | 'red' | 'muted'; icon: string }> = {
  'new-project': { label: 'Proyecto nuevo', tone: 'green', icon: 'spark' },
  'new-campaign': { label: 'Nueva campaña', tone: 'violet', icon: 'flag' },
  'testnet-open': { label: 'Nueva testnet', tone: 'violet', icon: 'flask' },
  'registration-open': { label: 'Apertura de registros', tone: 'blue', icon: 'door' },
  'rewards-start': { label: 'Inicio de recompensas', tone: 'green', icon: 'coin' },
  'token-launch': { label: 'Lanzamiento de token', tone: 'blue', icon: 'coin' },
  'campaign-closed': { label: 'Cierre de programa', tone: 'muted', icon: 'stop' },
  'requirements-change': { label: 'Cambio de requisitos', tone: 'amber', icon: 'cpu' },
  'points-change': { label: 'Cambio en puntos o tarifas', tone: 'amber', icon: 'chart' },
  suspicious: { label: 'Posible actividad sospechosa', tone: 'red', icon: 'alert' },
  stale: { label: 'Deja de actualizarse', tone: 'amber', icon: 'clock' },
  'site-down': { label: 'Sitio caído', tone: 'red', icon: 'alert' },
  'site-recovered': { label: 'Sitio recuperado', tone: 'green', icon: 'check' },
  'security-incident': { label: 'Incidente de seguridad', tone: 'red', icon: 'shield' },
  'status-change': { label: 'Cambio de estado', tone: 'amber', icon: 'swap' },
  press: { label: 'Mención en prensa', tone: 'muted', icon: 'news' },
};

export const COMPAT = {
  compatible: { label: 'Compatible', tone: 'green' as const, rank: 0 },
  limited: { label: 'Compatible con limitaciones', tone: 'amber' as const, rank: 1 },
  hardware: { label: 'Requiere hardware adicional', tone: 'violet' as const, rank: 2 },
  no: { label: 'No compatible', tone: 'red' as const, rank: 3 },
  insufficient: { label: 'Información insuficiente', tone: 'muted' as const, rank: 4 },
};
