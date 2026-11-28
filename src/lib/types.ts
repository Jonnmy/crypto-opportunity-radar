// Tipos compartidos. Los datos curados viven en data/projects.json (editados a mano, con fuentes).
// Las señales automáticas viven en public/data/*.json (las genera scripts/collect.mjs).
// Las evaluaciones (puntuación, compatibilidad, riesgos) se calculan en el navegador.

export type Tri = boolean | null;

export type CategoryId = 'bandwidth' | 'gpu' | 'cpu' | 'ai-data' | 'storage' | 'nodes' | 'testnets' | 'mining' | 'other';

export type StatusId =
  | 'upcoming' | 'waitlist' | 'testnet' | 'mainnet' | 'points' | 'rewards'
  | 'token' | 'ended' | 'suspended' | 'inactive' | 'discontinued';

export type OsSupport = 'yes' | 'no' | 'wsl' | 'vm' | 'unknown';
export type Method = 'desktop-app' | 'extension' | 'docker' | 'cli' | 'server' | 'hardware' | 'mobile';
export type RewardTier = 'confirmed' | 'historical' | 'estimate' | 'points' | 'speculative' | 'unknown';

export interface Source {
  id: string;
  url: string;
  title: string;
  consulted: string; // AAAA-MM-DD
  kind: 'official' | 'docs' | 'github' | 'market' | 'press' | 'other';
}

export interface SecurityFlag {
  level: 'high' | 'medium' | 'low';
  code: string;
  text: string;
  src?: string[];
}

export type EventType =
  | 'new-project' | 'new-campaign' | 'testnet-open' | 'registration-open' | 'rewards-start'
  | 'token-launch' | 'campaign-closed' | 'requirements-change' | 'points-change'
  | 'suspicious' | 'stale' | 'site-down' | 'site-recovered' | 'security-incident' | 'status-change' | 'press';

export interface HistoryItem {
  date: string;
  type: EventType;
  text: string;
  src: string[];
}

export interface Project {
  id: string;
  name: string;
  category: CategoryId;
  alsoIn: CategoryId[];
  tagline: string;
  description: string;
  whatYouDo: string;
  links: {
    website: string;
    docs: string | null;
    github: string | null;
    x: string | null;
    discord: string | null;
    telegram: string | null;
    download: string | null;
  };
  chain: string | null;
  token: { symbol: string | null; coingeckoId: string | null; note: string | null };
  status: StatusId[];
  statusNote: string;
  statusSrc: string[];
  discoveredAt: string;
  reviewedAt: string;
  lastOfficialUpdate: string | null;
  participation: {
    methods: Method[];
    os: { windows: OsSupport; linux: OsSupport; macos: OsSupport };
    osNote: string | null;
    gpu: 'required' | 'optional' | 'no' | 'unknown';
    consumerPc: 'yes' | 'limited' | 'no' | 'unknown';
    alwaysOn: Tri;
    alwaysOnNote: string | null;
    internet: Tri;
    upfront: 'none' | 'small' | 'large' | 'license' | 'unknown';
    upfrontNote: string | null;
    staking: 'none' | 'optional' | 'required' | 'unknown';
    stakingNote: string | null;
    countries: string | null;
    free: Tri;
    kyc: string | null;
    approval: boolean;
    steps: string[];
    src: string[];
  };
  requirements: {
    cpuCores: number | null;
    ramGB: number | null;
    diskGB: number | null;
    storageType: 'ssd' | 'nvme' | 'hdd' | null;
    uploadMbps: number | null;
    downloadMbps: number | null;
    gpuVendors: string[] | null;
    gpuModels: string[] | null;
    vramGB: number | null;
    publicIp: Tri;
    uptimePct: number | null;
    notes: string[];
    src: string[];
  };
  rewards: {
    tier: RewardTier;
    assets: string[];
    what: string;
    confirmed: Tri;
    howCalculated: string | null;
    distribution: string | null;
    withdrawal: string | null;
    realData: string | null;
    rates: { label: string; value: number; currency: string; per: string }[];
    src: string[];
  };
  costs: {
    powerNote: string;
    bandwidth: string | null;
    hardware: string | null;
    servers: string | null;
    other: string | null;
    src: string[];
  };
  evidence: {
    team: 'yes' | 'partial' | 'no' | null;
    teamNote: string | null;
    openSource: Tri;
    audits: Tri;
    docsQuality: number | null; // 0-5, valoración del revisor
    utility: number | null; // 0-10, valoración del revisor
    utilityNote: string;
    src: string[];
  };
  security: {
    flags: SecurityFlag[];
    permissions: string | null;
    dataShared: string | null;
  };
  discrepancies: { text: string; src: string[] }[];
  strengths: string[];
  weaknesses: string[];
  history: HistoryItem[];
  /** Fechas futuras confirmadas por una fuente oficial (cierres, inicios). Vacío si no hay ninguna. */
  keyDates?: { date: string; kind: 'end' | 'start' | 'other'; label: string; src: string[] }[];
  monitor: { watch: string[]; githubRepo: string | null; newsKeywords: string[]; officialDomains?: string[] };
  sources: Source[];
}

export interface ReviewedExcluded {
  id: string;
  name: string;
  reviewedAt: string;
  reason: string;
  src: Source[];
}

export interface CuratedData {
  version: number;
  updatedAt: string;
  projects: Project[];
  excluded: ReviewedExcluded[];
}

// ---------- Datos automáticos (public/data) ----------

export interface SiteSignal {
  url: string;
  ok: boolean;
  blocked?: boolean;
  status: number | null;
  finalUrl: string | null;
  error: string | null;
  checkedAt: string;
  lastOkAt: string | null;
  failStreak: number;
}

export interface GithubSignal {
  repo: string;
  pushedAt: string | null;
  stars: number | null;
  archived: boolean;
  checkedAt: string;
  error: string | null;
}

export interface MarketSignal {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  priceUsd: number | null;
  marketCap: number | null;
  rank: number | null;
  change7d: number | null;
  homepage: string | null;
  homepageMatch: boolean | null;
  checkedAt: string;
}

export interface WatchSignal {
  url: string;
  ok: boolean;
  hash: string | null;
  length: number;
  monitorable: boolean;
  changedAt: string | null;
  checkedAt: string;
}

export interface FeedSignal {
  url: string;
  latestTitle: string | null;
  latestDate: string | null;
  latestLink: string | null;
  checkedAt: string;
}

export interface ProjectSignals {
  site: SiteSignal | null;
  github: GithubSignal | null;
  market: MarketSignal | null;
  watch: WatchSignal[];
  feed: FeedSignal | null;
}

export interface SourceRun {
  id: string;
  name: string;
  ok: boolean;
  items: number;
  ms: number;
  error: string | null;
}

export interface RadarData {
  version: number;
  generatedAt: string | null;
  run: { startedAt: string; finishedAt: string; ok: boolean; sources: SourceRun[]; trigger: string } | null;
  projects: Record<string, ProjectSignals>;
}

export interface Candidate {
  key: string;
  name: string;
  source: 'coingecko' | 'github' | 'news' | 'feed' | 'defillama';
  sourceName: string;
  url: string;
  firstSeen: string;
  lastSeen: string;
  baseline: boolean;
  evidence: string;
  guessCategory: CategoryId | null;
  warnings: string[];
  extra: Record<string, string | number | null>;
}

export interface DiscoveriesData {
  generatedAt: string | null;
  baselineAt: string | null;
  lastRunAt: string | null;
  candidates: Candidate[];
}

export interface RadarEvent {
  id: string;
  date: string;
  projectId: string | null;
  type: EventType;
  title: string;
  detail: string;
  source: { name: string; url: string } | null;
  verified: boolean;
  origin: 'auto' | 'curated' | 'press';
  /** Qué cambió exactamente: valor anterior (si se conoce) y valor nuevo. */
  change?: { field: string; before: string | null; after: string | null };
}

export interface EventsData {
  events: RadarEvent[];
}

export interface RunLogEntry {
  startedAt: string;
  finishedAt: string;
  trigger: string;
  ok: boolean;
  newCandidates: number;
  newEvents: number;
  sources: SourceRun[];
  errors: string[];
}

export interface RunsData {
  runs: RunLogEntry[];
}

// ---------- Datos personales (localStorage) ----------

export type WatchStatus = 'interested' | 'researching' | 'pending-signup' | 'participating' | 'paused' | 'discarded';

export interface WatchEntry {
  status: WatchStatus;
  notes: string;
  addedAt: string;
  updatedAt: string;
}

export interface PcSpecs {
  os: 'windows' | 'linux' | 'macos' | '';
  cpu: string;
  cores: number | null;
  threads: number | null;
  ramGB: number | null;
  gpu: string;
  gpuVendor: 'nvidia' | 'amd' | 'intel' | 'apple' | 'none' | '';
  vramGB: number | null;
  diskFreeGB: number | null;
  storageType: 'nvme' | 'ssd' | 'hdd' | '';
  uploadMbps: number | null;
  downloadMbps: number | null;
  country: string;
  kwhPrice: number | null;
  currency: string; // moneda del precio del kWh: 'USD' o 'DOP'
  connection: 'fiber' | 'cable' | 'dsl' | 'wireless' | 'mobile' | 'satellite' | '';
  bandwidthSharePct: number | null; // % de tu conexión que aceptas compartir
  fxDop: number | null; // RD$ por 1 USD, la escribe el usuario
  watts: number | null; // consumo adicional al participar (W)
}

export interface PersonalData {
  v: 1;
  watch: Record<string, WatchEntry>;
  candidateMarks: Record<string, 'investigate' | 'dismissed'>;
  pc: PcSpecs | null;
  readEvents: string[];
  firstSeenProjects: Record<string, string>;
  settings: { repo: string; mutedAlertTypes: EventType[] };
}
