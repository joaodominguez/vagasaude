import { createHash } from "node:crypto";
import {
  assertJobsWritable,
  createJobRepository,
  siteJobsReadonly,
  type JobRepository,
  type JobsFile as StoredJobsFile,
} from "@/lib/job-repository";
import { cmsJobsEnabled, getCmsJobs } from "@/lib/cms-jobs";
import { normalizeInlineLists } from "@/lib/format-job-text";
import { shortenJobTitle, tidyTitleEnd } from "@/lib/shorten-job-title";
import { expireLongUnseen } from "./unseen-expiry";

export type StoredJob = {
  id: string;
  slug: string;
  title: string;
  company: string;
  locationDistrict: string;
  locationConcelho: string | null;
  profession: string;
  specialty: string | null;
  sector: "publico" | "privado" | "ipss";
  contractType: string | null;
  description: string;
  requirements: string | null;
  salary: string | null;
  applicationUrl: string;
  source: string;
  sourceId: string;
  dedupeHash: string;
  status: "published" | "pending_review" | "hidden" | "expired" | "duplicate";
  reviewReason: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  /** Última vez que o scraper da fonte devolveu esta vaga. */
  lastSeenAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type JobCardData = {
  slug: string;
  title: string;
  company: string;
  district: string;
  city: string;
  sector: "Público" | "Privado" | "Filantrópico";
  contract: string;
  profession: string;
  publishedLabel: string;
  publishedAt: string;
  expiresAt?: string | null;
  lastSeenAt?: string | null;
  /** Quando a vaga entrou no VagaSaúde (createdAt). Base dos alertas: muitas fontes só dão o dia. */
  firstSeenAt?: string;
  source?: string;
  sourceId?: string;
  description: string;
  requirements: string[];
  responsibilities: string[];
  applicationUrl: string;
  salary?: string | null;
  featured?: boolean;
};

type JobsFile = StoredJobsFile<StoredJob>;

const SECTOR_LABEL: Record<StoredJob["sector"], JobCardData["sector"]> = {
  publico: "Público",
  privado: "Privado",
  ipss: "Filantrópico",
};

// Onde as vagas ficam guardadas (jobs.json / jobs.db — ver job-repository.ts e JOB_STORE).
let jobRepository: JobRepository<StoredJob> | null = null;

function repo() {
  jobRepository ??= createJobRepository<StoredJob>();
  return jobRepository;
}

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCompany(company: string) {
  const raw = normalize(company);
  // Aliases de grupos privados conhecidos (antes de strip genérico).
  if (raw.includes("cuf") || raw.includes("jose de mello")) return "cuf";
  if (raw.includes("luz saude") || raw.includes("hospital da luz")) {
    return "luz saude";
  }
  if (raw.includes("lusiadas")) return "lusiadas";
  if (
    raw.includes("trofa saude") ||
    raw.includes("hospital da trofa") ||
    raw.includes("grupo vnc")
  ) {
    return "trofa saude";
  }
  if (raw.includes("joaquim chaves") || raw === "jcs") return "joaquim chaves";
  if (raw.includes("champalimaud")) return "champalimaud";
  if (raw.includes("germano de sousa") || raw.includes("germano sousa")) {
    return "germano de sousa";
  }
  if (raw.includes("hpa") || raw.includes("hospital particular do algarve")) {
    return "hpa";
  }
  if (raw.includes("holon")) return "holon";
  if (raw.includes("pharmabsc") || raw.includes("pharma bsc")) return "pharmabsc";
  return raw
    .replace(/\b(hospital|clinica|grupo|saúde|saude)\b/g, " ")
    .replace(/\b(e p e|epe|sa|s a)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function makeDedupeHash(title: string, company: string, district: string) {
  return createHash("sha256")
    .update(
      `${normalize(title)}|${normalizeCompany(company)}|${normalize(district)}`,
    )
    .digest("hex");
}

export function guessProfession(title: string, fallback = "Outros") {
  const t = normalize(title);
  // Só títulos que começam por "Formação …" (não texto de descrição).
  if (
    t.length < 70 &&
    t.startsWith("formacao ") &&
    !t.includes("interno") &&
    !t.includes("formacao especifica")
  ) {
    return "Formação";
  }
  const rules: Array<[string[], string]> = [
    // Formação antes de Enfermagem (ex.: "Formador de Enfermagem").
    [
      [
        "formador",
        "formadora",
        "formadores",
        "formadoras",
        "tecnico de formacao",
        "tecnica de formacao",
        "responsavel de formacao",
        "coordenador de formacao",
        "coordenadora de formacao",
        "instructor",
        "instrutor",
        "instrutora",
        "e-learning",
        "elearning",
        "educacao clinica",
        "treino clinico",
      ],
      "Formação",
    ],
    // Comercial/farma antes de Medicina/Farmácia (visitador médico, etc.).
    [
      [
        "delegado de informacao",
        "delegada de informacao",
        "visitador medico",
        "visitadora medica",
        "medical science liaison",
        "msl",
        "key account",
        "comercial farmaceut",
        "comercial farma",
        "sales medical",
        "medical sales",
        "business development",
        "account manager",
        "delegado comercial",
        "delegada comercial",
        "comercial de dispositivos",
        "product specialist",
        "especialista de produto",
      ],
      "Comercial / Farma",
    ],
    [
      [
        "farmaceut",
        "farmacia",
        "pharmacist",
        "tecnico de farmacia",
        "tecnica de farmacia",
        "auxiliar de farmacia",
        "diretor tec",
        "director tec",
        "diretor tecnico",
        "taf",
      ],
      "Farmácia",
    ],
    [
      [
        "auxiliar de acao medica",
        "auxiliar de accao medica",
        "auxiliar de acao",
        "auxiliar de accao",
        "assistente operacional",
        "assistentes operacionais",
        "geriatr",
        "cuidador",
        "cuidados continuados",
        "auxiliar de saude",
        "auxiliar de enferm",
        "auxiliar",
      ],
      "Auxiliares",
    ],
    [["enfermeir", "enfermagem", "nurse", "nursing"], "Enfermagem"],
    // Antes de Medicina — "assistente de medicina dentária" não é médico.
    [["assistente dent", "assistente de medicina dent"], "Administrativo"],
    [
      [
        "medico",
        "medica ",
        "medicas",
        "medicina geral",
        "medicina dentar",
        "medicina interna",
        "dentista",
        "cirurgi",
        "internato",
        "physician",
        "mgf",
        "clinica geral",
        "assistente graduado",
        "assistente hospitalar",
        "neurolog",
        "ginecolog",
        "obstetr",
        "pathologist",
        "patologista",
      ],
      "Medicina",
    ],
    [["fisioterapeut", "fisioterap", "physiotherapist", "physiotherapy"], "Fisioterapia"],
    [
      [
        "radiologia",
        "cardiopneumolog",
        "analises",
        "laboratorio",
        "laboratory",
        "diagnostico",
        "terapeut",
        "audiolog",
        "imagiolog",
        "ortoptic",
        "ortotic",
        "neurofisiolog",
        "anatomia patol",
        "histopatholog",
        "pathology",
        "oftalmolog",
        "higienista",
        "optometrist",
        "podolog",
        "research technician",
        "tecnico de investig",
        "biolog",
        "analises clinicas",
        "ciencias biomedicas",
      ],
      "Técnico de Saúde",
    ],
    [["psicolog", "psychologist", "neuropsychiatr"], "Psicologia"],
    [["nutric", "dietista"], "Nutrição"],
    [["assistente social", "equipa comunitaria"], "Assistência Social"],
    [
      [
        "coordenador",
        "coordenadora",
        "gestor de servico",
        "gestora de servico",
        "gestor hospital",
        "gestor de unidade",
        "gestora de unidade",
        "administrador hospitalar",
        "administrador",
        "director clinico",
        "diretor clinico",
        "diretora clinica",
        "recursos humanos",
        "qualidade",
        "compliance",
        "logistica",
        "armazem",
        "compras",
        "aprovisionamento",
        "manutencao",
        "financeiro",
        "contabil",
        "contas a receber",
        "administracao hospital",
        "gestao de utentes",
        "case manager",
        "gestor de caso",
        "seguranca no trabalho",
        "protecao de dados",
        "cozinheir",
        "restauracao",
        "lab manager",
        "lab administrator",
      ],
      "Gestão & suporte",
    ],
    [
      [
        "administrativ",
        "recepcion",
        "rececion",
        "secretaria",
        "gestor de cliente",
        "gestao do cliente",
        "servico ao cliente",
        "contact center",
        "assistente tecnico",
      ],
      "Administrativo",
    ],
  ];
  for (const [needles, label] of rules) {
    if (needles.some((needle) => t.includes(normalize(needle)))) return label;
  }
  // IT / investigação explícitos
  if (
    [
      "motorista",
      "helpdesk",
      "informatica",
      "sistemas",
      "data analytics",
      "engenheir",
      "postdoc",
      "postdoctoral",
      "phd student",
      "investigador",
      "researcher",
      "gestor aplicacional",
    ].some((needle) => t.includes(needle))
  ) {
    return "Outros";
  }
  return fallback;
}

export function slugify(text: string) {
  return normalize(text).replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 80);
}

export function buildJobSlug(title: string, company: string, sourceId: string) {
  const base = `${slugify(title)}-${slugify(company)}-${slugify(sourceId)}`
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base.slice(0, 100);
}

function slugNeedsRepair(slug: string) {
  // Barras/espacos partem a rota /vagas/[slug].
  return !slug || /[\/\\?#%\s]/.test(slug);
}

function publishedLabel(value: string | null) {
  if (!value) return "Recente";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recente";
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (diffDays <= 0) return "Hoje";
  if (diffDays === 1) return "Ontem";
  if (diffDays < 7) return `Há ${diffDays} dias`;
  return date.toLocaleDateString("pt-BR");
}

function isListItem(line: string) {
  return /^[-•*]\s+\S/.test(line) || /^\d+[.)]\s+\S/.test(line);
}

function cleanDescription(text: string) {
  const lines = normalizeInlineLists(text)
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => {
      if (!line) return true;
      if (line.startsWith(".") || line.includes("{") || line.includes("}")) {
        return false;
      }
      if (/^a document with/i.test(line)) return false;
      return true;
    });

  const compacted: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      const prev = [...compacted].reverse().find((l) => l !== "") ?? "";
      const next = lines.slice(i + 1).find((l) => l !== "") ?? "";
      if (!prev || !next) continue;
      // Listas compactas; sem linha vazia entre título/intro e a lista.
      if (isListItem(prev) && isListItem(next)) continue;
      if (!isListItem(prev) && isListItem(next)) continue;
      if (compacted[compacted.length - 1] === "") continue;
      compacted.push("");
      continue;
    }
    compacted.push(line);
  }

  return compacted.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function splitList(text: string | null): string[] {
  if (!text) return [];
  return cleanDescription(text)
    .split(/\n+/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((line) => line.length > 8)
    .slice(0, 8);
}

const SECTION_HEADING_RE =
  /^(condi[cç][oõ]es\s+oferecidas|requisitos|perfil|responsabilidades|o\s+que\s+oferecemos|benef[ií]cios|fun[cç][aã]o|descri[cç][aã]o)\s*:?\s*$/i;

/** Extrai bullets sob um heading (ex.: "Responsabilidades:") da descrição. */
function extractSectionBullets(
  description: string,
  heading: RegExp,
): string[] {
  const lines = cleanDescription(description).split("\n");
  let capturing = false;
  const items: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const asHeading = line.replace(/:$/, "").trim();
    if (SECTION_HEADING_RE.test(asHeading) || SECTION_HEADING_RE.test(line)) {
      capturing = heading.test(asHeading);
      continue;
    }
    if (!capturing) continue;
    const bullet = line.replace(/^[-•*\d.)\s]+/, "").trim();
    if (bullet.length > 8) items.push(bullet);
  }
  return items.slice(0, 8);
}

const DAY_MS = 86_400_000;
/** Vaga publicada há mais de 1 ano sem data de fim futura: tratada como encerrada. */
const MAX_JOB_AGE_DAYS = 365;
/** Fonte sem devolver a vaga há 7 dias (~28 execuções falhadas): tratada como encerrada. */
const MAX_UNSEEN_DAYS = 7;

/** "Publicado em 16/02/2023 15h15" (INCA) e outros dd/mm/aaaa. */
function parseLooseDate(value: string | null | undefined) {
  if (!value) return null;
  const direct = Date.parse(value);
  if (!Number.isNaN(direct)) return direct;
  const m = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const t = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return Number.isNaN(t) ? null : t;
}

/**
 * Data de publicação real: a da fonte se for válida e não futura; senão a
 * primeira vez que vimos a vaga (createdAt). Nunca a hora do pedido.
 */
export function normalizePublishedAt(
  value: string | null | undefined,
  firstSeen: string,
) {
  const t = parseLooseDate(value);
  if (t == null || t > Date.now()) return firstSeen;
  return value && !Number.isNaN(Date.parse(value)) ? value : new Date(t).toISOString();
}

/**
 * Data de publicação estável. Algumas fontes (net-empregos, iefp…) «republicam» anúncios e a data
 * da fonte avança para hoje; a vaga não é nova. Usa-se a mais antiga entre a data da fonte e a
 * primeira vez que a vimos (createdAt). Se a fonte tiver uma data original anterior ao createdAt,
 * essa mantém-se; nunca se inventa uma data.
 */
export function stablePublishedAt(
  value: string | null | undefined,
  firstSeen: string,
) {
  const normalized = normalizePublishedAt(value, firstSeen);
  const published = parseLooseDate(normalized);
  const seen = parseLooseDate(firstSeen);
  return published != null && seen != null && seen < published ? firstSeen : normalized;
}

/** Na reingestão de uma vaga existente a data de publicação nunca avança (só pode recuar). */
function ingestPublishedAt(
  incoming: string | null | undefined,
  existing: string | null | undefined,
  firstSeen: string,
) {
  const next = normalizePublishedAt(incoming || existing, firstSeen);
  if (!existing) return next;
  const kept = normalizePublishedAt(existing, firstSeen);
  const a = parseLooseDate(next);
  const b = parseLooseDate(kept);
  return a != null && b != null && b < a ? kept : next;
}

/**
 * Prazo (expiresAt) coerente (2026-11-20). Diagnóstico nos dados BR: os 6.647 prazos guardados eram só
 * data ("2026-11-20", Gupy/Rede D'Or…), lidos como 00:00 UTC — o último dia de candidaturas contava
 * como já terminado às 21h do dia anterior em Brasília; 84 prazos eram anteriores à publicação
 * (editais PCI com data antiga) e outros eram inválidos.
 * - só data (aaaa-mm-dd ou dd/mm/aaaa) → fim desse dia em Brasília (23:59:59-03:00), em ISO UTC;
 * - inválido, ano absurdo ou anterior à publicação → null (sem prazo conhecido);
 * - com hora → mantém o instante.
 * É idempotente: aplica-se na ingestão e na leitura (dados já guardados).
 */
const BR_END_OF_DAY = "T23:59:59-03:00";

export function normalizeExpiresAt(
  value: string | null | undefined,
  publishedAt?: string | null,
): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  let ms = NaN;
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const br = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (iso) {
    ms = Date.parse(`${raw}${BR_END_OF_DAY}`);
  } else if (br) {
    const day = `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
    ms = Date.parse(`${day}${BR_END_OF_DAY}`);
  } else {
    ms = Date.parse(raw);
  }
  if (Number.isNaN(ms)) return null;
  const year = new Date(ms).getUTCFullYear();
  if (year < 2000 || year > new Date().getUTCFullYear() + 3) return null;
  const published = publishedAt ? Date.parse(publishedAt) : NaN;
  // Prazo antes do dia da publicação: dado da fonte inutilizável (o dia da publicação ainda conta).
  if (!Number.isNaN(published) && ms < published - DAY_MS) return null;
  return new Date(ms).toISOString();
}

/** Prazo normalizado de uma vaga guardada (ver normalizeExpiresAt). */
function storedExpiresAt(job: StoredJob): string | null {
  return normalizeExpiresAt(job.expiresAt, normalizePublishedAt(job.publishedAt, job.createdAt));
}

function isPastExpiry(job: StoredJob) {
  const expires = Date.parse(storedExpiresAt(job) || "");
  return !Number.isNaN(expires) && expires < Date.now();
}

function hasFutureExpiry(job: StoredJob) {
  const expires = Date.parse(storedExpiresAt(job) || "");
  return !Number.isNaN(expires) && expires >= Date.now();
}

/** Vaga publicada que já não deve ser servida como ativa (listagens, sitemap, JobPosting). */
function isInactive(job: StoredJob) {
  return isClosedNoticeTitle(job.title) || isInactiveByDate(job);
}

/** A parte de isInactive que depende da hora (prazo, última vez vista, idade). */
function isInactiveByDate(job: StoredJob) {
  const now = Date.now();
  const lastSeen = Date.parse(job.lastSeenAt || job.updatedAt || "");
  // Prazo da fonte passado, mas a fonte ainda publica a vaga (visto há <2 dias):
  // continua ativa — o validThrough passa a ser última vez vista + 30 dias.
  const seenRecently = !Number.isNaN(lastSeen) && now - lastSeen < 2 * DAY_MS;
  if (isPastExpiry(job) && !seenRecently) return true;
  if (!Number.isNaN(lastSeen) && now - lastSeen > MAX_UNSEEN_DAYS * DAY_MS) {
    return true;
  }
  if (hasFutureExpiry(job)) return false;
  const published = parseLooseDate(normalizePublishedAt(job.publishedAt, job.createdAt));
  return published != null && now - published > MAX_JOB_AGE_DAYS * DAY_MS;
}

/** Listagem/home: evita parse de descrições longas (PCI/Gupy) em milhares de vagas. */
function toJobCardListItem(job: StoredJob): JobCardData {
  return {
    slug: job.slug,
    title: tidyTitleEnd(job.title),
    company: job.company,
    district: job.locationDistrict,
    city: job.locationConcelho || job.locationDistrict,
    sector: SECTOR_LABEL[job.sector],
    contract: job.contractType || "A definir",
    profession: job.profession,
    publishedLabel: publishedLabel(stablePublishedAt(job.publishedAt, job.createdAt)),
    publishedAt: stablePublishedAt(job.publishedAt, job.createdAt),
    firstSeenAt: job.createdAt,
    expiresAt: storedExpiresAt(job),
    lastSeenAt: job.lastSeenAt || job.updatedAt,
    source: job.source,
    sourceId: job.sourceId,
    description: "",
    requirements: [],
    responsibilities: [],
    applicationUrl: job.applicationUrl,
    salary: job.salary,
  };
}

export function toJobCard(job: StoredJob): JobCardData {
  const description = cleanDescription(job.description);
  const requirements = splitList(job.requirements);
  const descriptionLines = splitList(description);
  const thinDescription =
    description.length < 80 && !/\n/.test(description.trim());
  // Preferir bullets da secção "Responsabilidades" (scrapers Gupy/IEFP).
  const sectionResponsibilities = extractSectionBullets(
    description,
    /^responsabilidades$/i,
  );
  // Com requirements reais e sem secção, "Responsabilidades" usa só o 1.º
  // bloco da descrição (perfil), para não misturar com "Condições oferecidas".
  const profileBlock = description.split(/\n\n+/)[0] || description;
  const responsibilitySource =
    sectionResponsibilities.length > 0
      ? sectionResponsibilities
      : requirements.length > 0
        ? splitList(profileBlock)
        : descriptionLines;
  return {
    slug: job.slug,
    title: tidyTitleEnd(job.title),
    company: job.company,
    district: job.locationDistrict,
    city: job.locationConcelho || job.locationDistrict,
    sector: SECTOR_LABEL[job.sector],
    contract: job.contractType || "A definir",
    profession: job.profession,
    publishedLabel: publishedLabel(stablePublishedAt(job.publishedAt, job.createdAt)),
    publishedAt: stablePublishedAt(job.publishedAt, job.createdAt),
    firstSeenAt: job.createdAt,
    expiresAt: storedExpiresAt(job),
    lastSeenAt: job.lastSeenAt || job.updatedAt,
    source: job.source,
    sourceId: job.sourceId,
    description,
    requirements:
      requirements.length > 0
        ? requirements
        : !thinDescription && descriptionLines.slice(0, 4).length > 0
          ? descriptionLines.slice(0, 4)
          : ["Consulte os detalhes e candidate-se no site da entidade."],
    responsibilities:
      responsibilitySource.slice(0, 5).length > 0
        ? responsibilitySource.slice(0, 5)
        : ["Consultar descrição completa na página da entidade."],
    applicationUrl: job.applicationUrl,
    salary: job.salary,
  };
}

// Cache em memória do ficheiro (10 MB+) para não reler/parsear em cada pedido.
// Invalida automaticamente quando o mtime do jobs.json muda (scrape/admin).
let jobsCache: { mtimeMs: number; file: JobsFile } | null = null;

// Cards + índice por slug derivados do ficheiro. Evita toJobCard×N e scans lineares
// em cada SSR (detalhe/home/listagem). Soft-TTL refresca publishedLabel ("Hoje").
const CARDS_TTL_MS = 60_000;
type DerivedJobsCache = {
  mtimeMs: number;
  builtAt: number;
  /** Publicadas sem título de aviso (não depende da hora). */
  candidates: StoredJob[];
  /** Ativas quando a cache foi construída (depende da hora: prazos, vistas há >7 dias). */
  active: StoredJob[];
  cards: JobCardData[];
  bySlug: Map<string, StoredJob>;
  /** Republicações: slug da cópia → slug da vaga principal. */
  canonicalOf: Map<string, string>;
  /** Variantes do nome do empregador → nome a mostrar. */
  companyNames: Map<string, string>;
};
let derivedJobsCache: DerivedJobsCache | null = null;

function clearDerivedJobsCache() {
  derivedJobsCache = null;
}

/**
 * Fila para ler-alterar-gravar o jobs.json: dois ingests em simultâneo liam a
 * mesma versão e o segundo a gravar apagava as alterações do primeiro.
 */
let jobsFileQueue: Promise<unknown> = Promise.resolve();

function withJobsFileLock<T>(operation: string, task: () => Promise<T>): Promise<T> {
  // Só leitura (J6): falha antes de ler/calcular; o guard final está em job-repository (save) e writeJobsFile.
  try {
    assertJobsWritable(operation);
  } catch (error) {
    return Promise.reject(error);
  }
  const run = jobsFileQueue.then(task, task);
  jobsFileQueue = run.catch(() => undefined);
  return run;
}

/** Nº de vagas da última versão lida/gravada (para a guarda do writeJobsFile). */
let knownJobsCount = 0;

/**
 * Ponto único de leitura das vagas (fase J4). Com CMS_JOBS=1 (+ CMS_URL, CMS_TENANT) vêm do CMS; se o CMS não tem
 * dados (nem em memória nem em disco) cai-se para o jobs.json/jobs.db. Sem o interruptor: o repositório, como sempre.
 * A escrita (ingest e manutenções) usa readFileJobs(): continua a ler e a escrever só o repositório.
 * Com SITE_JOBS_READONLY=1 (J6) o ficheiro é o espelho escrito pelo CMS: lê-se tal como está, sem reparar nem regravar.
 */
async function readJobsSource(): Promise<{ file: JobsFile; version: number }> {
  if (cmsJobsEnabled()) {
    const cms = await getCmsJobs();
    // versão negativa: não pode coincidir com um mtime do ficheiro
    if (cms) return { file: cms.file as JobsFile, version: -cms.version };
  }
  const file = await readFileJobs();
  return { file, version: jobsCache?.mtimeMs ?? 0 };
}

async function readJobsFile(): Promise<JobsFile> {
  return (await readJobsSource()).file;
}

async function readFileJobs(): Promise<JobsFile> {
  try {
    const mtimeMs = await repo().version();
    if (jobsCache && jobsCache.mtimeMs === mtimeMs) {
      return jobsCache.file;
    }
    const parsed = await repo().load();
    const jobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
    knownJobsCount = jobs.length;
    // Só leitura (J6): nem repara nem regrava; o jobs.json é o espelho do CMS e lê-se tal como está.
    const repaired = siteJobsReadonly() ? { jobs, changed: false } : repairJobSlugs(jobs);
    const file: JobsFile = {
      updatedAt: parsed.updatedAt,
      jobs: repaired.jobs,
    };
    if (repaired.changed) {
      file.updatedAt = new Date().toISOString();
      await writeJobsFile(file);
      return file;
    }
    jobsCache = { mtimeMs, file };
    clearDerivedJobsCache();
    return file;
  } catch (error) {
    // Ainda não há ficheiro (1.ª execução): base vazia.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { updatedAt: new Date(0).toISOString(), jobs: [] };
    }
    // Ilegível (ex.: lido a meio de uma escrita): nunca devolver vazio — o ingest
    // seguinte gravava por cima e apagava o histórico (BR, 2026-10-27).
    if (jobsCache) return jobsCache.file;
    throw new Error(`jobs.json ilegível: ${(error as Error).message}`);
  }
}

function sameJobs(a: StoredJob[], b: StoredJob[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Atualiza as etiquetas relativas ("Hoje", "Há 3 dias") com o passar do tempo. Uma vaga que
 * já tinha 7+ dias quando as etiquetas foram calculadas (labelsAt) mostra a data fixa, que
 * não muda mais: só se recalculam as outras. Devolve a mesma lista se nada mudou.
 */
function refreshPublishedLabels(cards: JobCardData[], labelsAt: number) {
  let next: JobCardData[] | null = null;
  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i];
    const time = Date.parse(card.publishedAt);
    if (!Number.isNaN(time) && labelsAt - time >= 7 * DAY_MS) continue;
    const label = publishedLabel(card.publishedAt);
    if (label === card.publishedLabel) continue;
    next ??= cards.slice();
    next[i] = { ...card, publishedLabel: label };
  }
  return next ?? cards;
}

async function getDerivedJobsCache(): Promise<DerivedJobsCache> {
  const { file, version: mtimeMs } = await readJobsSource();
  const now = Date.now();
  if (derivedJobsCache && derivedJobsCache.mtimeMs === mtimeMs) {
    if (now - derivedJobsCache.builtAt < CARDS_TTL_MS) return derivedJobsCache;
    // Mesmos dados, só passou o tempo. Se as vagas ativas são as mesmas, basta atualizar as
    // etiquetas "Hoje"/"Ontem" (milissegundos) em vez de reconstruir tudo — a reconstrução
    // (~0,7 s no BR) bloqueava a app e atrasava os cliques de 60 em 60 s.
    const active = derivedJobsCache.candidates.filter((job) => !isInactiveByDate(job));
    if (sameJobs(active, derivedJobsCache.active)) {
      derivedJobsCache = {
        ...derivedJobsCache,
        builtAt: now,
        cards: refreshPublishedLabels(derivedJobsCache.cards, derivedJobsCache.builtAt),
      };
      return derivedJobsCache;
    }
  }

  // Slugs truncados a 100 caracteres podem coincidir entre vagas diferentes: a igual slug vence o
  // melhor estado (publicada > em revisão > expirada > duplicada/oculta). Antes vencia a última lida,
  // e uma cópia duplicada/expirada tapava a publicada → 404 (alerta de integridade, 2026-11-13).
  const statusRank = (job: StoredJob) =>
    job.status === "published" ? 0 : job.status === "pending_review" ? 1 : job.status === "expired" ? 2 : 3;
  const bySlug = new Map<string, StoredJob>();
  const setBest = (key: string, job: StoredJob) => {
    const current = bySlug.get(key);
    if (!current || statusRank(job) < statusRank(current)) bySlug.set(key, job);
  };
  for (const job of file.jobs) {
    setBest(job.slug, job);
    const normalized = slugify(job.slug);
    if (normalized && normalized !== job.slug) setBest(normalized, job);
  }

  const candidates = file.jobs.filter(
    (job) => job.status === "published" && !isClosedNoticeTitle(job.title),
  );
  const active = candidates.filter((job) => !isInactiveByDate(job));
  const canonicalOf = findRepostings(active);
  const listed = active
    .filter((job) => !canonicalOf.has(job.slug))
    .map(toJobCardListItem);
  const companyNames = buildCompanyDisplayNames(listed.map((card) => card.company));
  const cards = listed
    .map((card) => {
      const company = companyNames.get(card.company);
      return company ? { ...card, company } : card;
    })
    .sort((a, b) => {
      const byPublished = b.publishedAt.localeCompare(a.publishedAt);
      if (byPublished !== 0) return byPublished;
      return a.title.localeCompare(b.title, "pt");
    });

  derivedJobsCache = {
    mtimeMs,
    builtAt: now,
    candidates,
    active,
    cards,
    bySlug,
    canonicalOf,
    companyNames,
  };
  return derivedJobsCache;
}

/** Sufixos legais e palavras genéricas ignorados ao juntar variantes do nome do empregador. */
const COMPANY_NAME_NOISE =
  /\b(s a|sa|s s|lda|ltda|unipessoal|eireli|epp|epe|e p e|ip|i p|portugal|brasil|grupo|group)\b/g;

function companyNameKey(name: string) {
  return normalize(name).replace(COMPANY_NAME_NOISE, " ").replace(/\s+/g, " ").trim();
}

/**
 * Variantes do mesmo empregador ("IVC EVIDENSIA PORTUGAL S A" / "IVC Evidensia",
 * "ULS …, EPE" / "ULS …, E.P.E.") → um só nome de apresentação: o mais usado,
 * preferindo o que não está todo em maiúsculas. Devolve nome original → nome a mostrar.
 */
function buildCompanyDisplayNames(companies: string[]) {
  const counts = new Map<string, number>();
  for (const name of companies) counts.set(name, (counts.get(name) ?? 0) + 1);
  const rank = (name: string) =>
    (name !== name.toUpperCase() ? 1_000_000 : 0) + (counts.get(name) ?? 0);
  const best = new Map<string, string>();
  for (const name of counts.keys()) {
    const key = companyNameKey(name);
    if (!key) continue;
    const current = best.get(key);
    if (!current || rank(name) > rank(current)) best.set(key, name);
  }
  const display = new Map<string, string>();
  for (const name of counts.keys()) {
    const preferred = best.get(companyNameKey(name));
    if (preferred && preferred !== name) display.set(name, preferred);
  }
  return display;
}

/**
 * Republicações da mesma vaga (mesmo título, entidade, local e descrição, IDs
 * diferentes na fonte — ex.: Seconci ×33, DaVita ×22). Fica a mais antiga;
 * as outras saem das listagens/sitemap e apontam canonical para ela.
 * Devolve slug da cópia → slug da principal.
 */
function findRepostings(active: StoredJob[]) {
  const groups = new Map<string, StoredJob[]>();
  for (const job of active) {
    const key = [
      normalize(job.title),
      normalize(job.company),
      normalize(job.locationConcelho || job.locationDistrict),
      normalize(job.description).slice(0, 400),
    ].join("|");
    const list = groups.get(key);
    if (list) list.push(job);
    else groups.set(key, [job]);
  }
  const canonicalOf = new Map<string, string>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sorted = list
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.slug.localeCompare(b.slug));
    for (const copy of sorted.slice(1)) canonicalOf.set(copy.slug, sorted[0].slug);
  }
  return canonicalOf;
}

function repairJobSlugs(jobs: StoredJob[]) {
  let changed = false;
  const next = jobs.map((job) => {
    if (!slugNeedsRepair(job.slug)) return job;
    changed = true;
    return {
      ...job,
      slug: buildJobSlug(job.title, job.company, job.sourceId),
      updatedAt: new Date().toISOString(),
    };
  });
  return { jobs: next, changed };
}

async function writeJobsFile(file: JobsFile) {
  assertJobsWritable("writeJobsFile");
  // Uma escrita que deixa menos de metade das vagas é quase de certeza um bug
  // (ex.: base lida como vazia): recusar em vez de apagar o histórico.
  if (knownJobsCount >= 100 && file.jobs.length < knownJobsCount / 2) {
    throw new Error(
      `Escrita do jobs.json recusada: passaria de ${knownJobsCount} para ${file.jobs.length} vagas.`,
    );
  }
  // Cópia diária + escrita atómica (ver job-repository.ts).
  await repo().save(file);
  knownJobsCount = file.jobs.length;
  // Manter o cache coerente após escrita (ingest/reclassify/repair).
  try {
    jobsCache = { mtimeMs: await repo().version(), file };
  } catch {
    jobsCache = null;
  }
  clearDerivedJobsCache();
}

export async function listAllStoredJobs() {
  const file = await readJobsFile();
  return file.jobs
    .slice()
    .sort((a, b) => {
      const aDate = a.updatedAt || a.publishedAt || a.createdAt;
      const bDate = b.updatedAt || b.publishedAt || b.createdAt;
      return bDate.localeCompare(aDate);
    });
}

/** Admin (só leitura): registo completo por id, em qualquer estado, e as outras entradas
 * com o mesmo dedupeHash (a mesma vaga noutras fontes / duplicados). */
export async function getStoredJobById(id: string) {
  const file = await readJobsFile();
  const job = file.jobs.find((item) => item.id === id);
  if (!job) return null;
  const sameHash = file.jobs.filter(
    (item) => item.dedupeHash === job.dedupeHash && item.id !== job.id,
  );
  return { job, sameHash };
}

export async function listStoredJobs(status: StoredJob["status"] = "published") {
  const jobs = await listAllStoredJobs();
  return jobs.filter((job) => job.status === status);
}

function lookupStoredJob(
  bySlug: Map<string, StoredJob>,
  slug: string,
): StoredJob | null {
  const direct = bySlug.get(slug);
  if (direct) return direct;
  const normalized = slugify(slug);
  if (!normalized) return null;
  return bySlug.get(normalized) ?? null;
}

export async function getStoredJobBySlug(slug: string) {
  const { bySlug } = await getDerivedJobsCache();
  const match = lookupStoredJob(bySlug, slug);
  if (!match || match.status !== "published") return null;
  return match;
}

export async function getStoredJobBySlugIncludingExpired(slug: string) {
  const { bySlug } = await getDerivedJobsCache();
  const match = lookupStoredJob(bySlug, slug);
  if (!match) return null;

  if (match.status === "published") {
    if (isInactive(match)) {
      return { job: match, expired: true as const };
    }
    return { job: match, expired: false as const };
  }
  if (match.status === "expired" || isInactive(match)) {
    return { job: match, expired: true as const };
  }
  // 15/12/2026: duplicadas (cópia de outra fonte) e em revisão já não dão 404: mostram «Vaga encerrada»
  // com vagas semelhantes (noindex). Há links (ChatGPT, partilhas) para estas páginas. `hidden` continua 404.
  if (match.status === "duplicate" || match.status === "pending_review") {
    return { job: match, expired: true as const };
  }
  return null;
}

export async function listJobCards() {
  const { cards } = await getDerivedJobsCache();
  return cards;
}

function isClosedNoticeTitle(title: string) {
  const t = normalize(title);
  return (
    t.includes("lista de classificacao") ||
    t.includes("lista de ordenacao") ||
    t.includes("homologacao da lista") ||
    t.includes("classificacao final") ||
    t.includes("anulacao do ato") ||
    t.includes("anulacao da referencia") ||
    t.startsWith("anulacao ") ||
    // Avisos de procedimentos (INEM/DRE), não vagas.
    t.startsWith("nota informativa") ||
    t.startsWith("convocatoria") ||
    t.includes("lista de candidatos") ||
    t.includes("lista unitaria") ||
    t.includes("lista da avaliacao") ||
    t.includes("retificacao da lista") ||
    // Título partido pelo encurtador (ex.: "(306 (306 vagas)").
    /^\(\d/.test(title.trim()) ||
    // Fora do âmbito: apoio ao cliente noutras línguas.
    /\bassistenza clienti\b|\bin (?:italiano|tedesco|francese)\b/.test(t)
  );
}

const CONCURSO_JUDICIAL_TOKEN_RE =
  /(?:^|\s)(?:trt|tre|trf|stj|stf|stm|tse|mpu|tcu|tce)(?:\s|$|-)/;
const CONCURSO_NON_HEALTH_TOKEN_RE =
  /(?:^|\s)(?:trt|tre|trf|stj|stf|stm|tse|mpu|tcu|tce)(?:\s|$|-)/;
const CONCURSO_JUDICIAL_PHRASES = [
  "tribunal",
  "judiciario",
  "analista judiciario",
  "tecnico judiciario",
  "oficial de justica",
  "ministerio publico",
  "defensoria",
  "cartorio",
];
const CONCURSO_NON_HEALTH_PHRASES = [
  "tribunal",
  "judiciario",
  "analista judiciario",
  "tecnico judiciario",
  "oficial de justica",
  "cartorio",
  "ministerio publico",
  "defensoria",
  "policia federal",
  "policia civil",
  "policia militar",
  "policia rodoviaria",
  "guarda municipal",
  "corpo de bombeiros",
  "bombeiro militar",
  "bombeiros militar",
  "exercito",
  "marinha do brasil",
  "aeronautica",
  "comando da aeronautica",
  "correios",
  "banco do brasil",
  "receita federal",
  "detran",
  "ibge",
  "transpetro",
  "relacoes exteriores",
  "educacao fisica",
  "concurso publico nacional unificado",
  "concurso nacional unificado",
  "agente penitenciario",
  "escrivao",
  "delegado",
];

const STRONG_CARGO_RES = [
  /\bpara\s+(?:o\s+)?(?:cargo\s+de\s+)?(?:tecnic[oa]s?\s+de\s+enfermagem|auxiliares?\s+de\s+enfermagem|enfermeir[oa]s?|m[eé]dic[oa]s?|medicina(?!\s+veterinar)|dentistas?|odont[oó]log[oa]s?|odontologia|fisioterapeutas?|fisioterapia|psic[oó]log[oa]s?|psicologia|nutricionistas?|nutri[cç][aã]o|farmac[eê]utic[oa]s?|farm[aá]cia|fonoaudi[oó]log[oa]s?|biom[eé]dic[oa]s?|terapeutas?\s+ocupacionais?|assistentes?\s+sociais?)\b/i,
  /\bcargos?\s+(?:de\s+)?(?:tecnic[oa]s?\s+de\s+enfermagem|auxiliares?\s+de\s+enfermagem|enfermeir[oa]s?|m[eé]dic[oa]s?|medicina(?!\s+veterinar)|dentistas?|odont[oó]log[oa]s?|odontologia|fisioterapeutas?|fisioterapia|psic[oó]log[oa]s?|psicologia|nutricionistas?|nutri[cç][aã]o|farmac[eê]utic[oa]s?|farm[aá]cia|fonoaudi[oó]log[oa]s?|biom[eé]dic[oa]s?|terapeutas?\s+ocupacionais?|assistentes?\s+sociais?)\b/i,
  /\bvagas?\s+(?:para|de)\s+(?:tecnic[oa]s?\s+de\s+enfermagem|auxiliares?\s+de\s+enfermagem|enfermeir[oa]s?|m[eé]dic[oa]s?|medicina(?!\s+veterinar)|dentistas?|odont[oó]log[oa]s?|odontologia|fisioterapeutas?|fisioterapia|psic[oó]log[oa]s?|psicologia|nutricionistas?|nutri[cç][aã]o|farmac[eê]utic[oa]s?|farm[aá]cia|fonoaudi[oó]log[oa]s?|biom[eé]dic[oa]s?|terapeutas?\s+ocupacionais?|assistentes?\s+sociais?)\b/i,
  /\b(?:enfermeir[oa]s?|m[eé]dic[oa]s?|dentistas?|psic[oó]log[oa]s?)[^.\n]{0,48}\(\s*\d+\s*vagas?/i,
  /\boficiais?\s+(?:m[eé]dic|odont)/i,
  /\b(?:1[oº°]?|primeiro)\s*ten\b[^.\n]{0,40}\b(?:m[eé]dic|dentista|psic)/i,
  /\b(?:areas?|na area)\s+d[ae]\s+sa[uú]de\b/i,
  /\bservi[cç]o\s+de\s+sa[uú]de\b/i,
  /\boportunidades?\s+para\s+(?:enfermeir[oa]s?|m[eé]dic[oa]s?|dentistas?|psic[oó]log[oa]s?)\b/i,
];

function isJudicialConcursoSignal(
  title: string,
  company?: string | null,
  slug?: string | null,
) {
  const blob = normalize(`${title} ${company || ""} ${slug || ""}`);
  if (!blob) return false;
  if (CONCURSO_JUDICIAL_TOKEN_RE.test(` ${blob} `)) return true;
  return CONCURSO_JUDICIAL_PHRASES.some((p) => blob.includes(p));
}

function hasStrongConcursoHealthCargo(text: string) {
  return STRONG_CARGO_RES.some((rx) => rx.test(text));
}

function judicialAllowsHealthCargo(text: string) {
  const n = normalize(text);
  if (
    /analista judiciario|tecnico judiciario|oficial de justica|analistas e tecnicos|analista e tecnico/.test(
      n,
    )
  ) {
    return false;
  }
  if (
    /especialidade\s+(?:enfermagem|medicina|medico(?:\s+do\s+trabalho)?|odontologia|psicologia|servico social|farmacia|fisioterapia|nutricao)/.test(
      n,
    )
  ) {
    return false;
  }
  return hasStrongConcursoHealthCargo(text);
}

function headerNonHealthSignal(title: string, company?: string | null) {
  const blob = normalize(`${title} ${company || ""}`);
  if (!blob) return false;
  if (CONCURSO_NON_HEALTH_TOKEN_RE.test(` ${blob} `)) return true;
  return CONCURSO_NON_HEALTH_PHRASES.some((p) => blob.includes(p));
}

/** Espelha scrapers-br/common/normalize.looks_like_health_concurso. */
export function looksLikeHealthConcurso(
  title: string,
  company?: string | null,
  summary?: string | null,
  slug?: string | null,
) {
  const raw = `${title} ${company || ""} ${summary || ""}`;
  const blob = normalize(raw);
  if (!blob) return false;

  // Tribunais/MP antes de keywords clínicas (evita retítulo falso Enfermeiro).
  if (isJudicialConcursoSignal(title, company, slug)) {
    return judicialAllowsHealthCargo(raw);
  }
  if (headerNonHealthSignal(title, company)) {
    return hasStrongConcursoHealthCargo(raw);
  }

  const healthEmployers = [
    "secretaria de saude",
    "ministerio da saude",
    "fiocruz",
    "imip",
    "hospital",
    "santa casa",
    "hemocentro",
    "samu",
    "fundacao de saude",
    "fundacao saude",
    "instituto de medicina",
    "escola de saude",
    "servico de saude",
    "sesa",
  ];
  if (healthEmployers.some((h) => blob.includes(h))) return true;

  const clinical = [
    "enfermeir",
    "enfermagem",
    "medico",
    "medica ",
    "odontolog",
    "dentista",
    "fisioterap",
    "nutricion",
    "psicolog",
    "farmaceut",
    "farmacia",
    "fonoaudi",
    "biomedic",
    "radiolog",
    "terapeuta ocupacional",
    "terapia ocupacional",
    "assistente social",
    "auxiliar de enfermagem",
    "tecnico de enfermagem",
    "tecnica de enfermagem",
    "agente comunitario",
    "agente de saude",
    "samu",
    "ubs",
    "hospital",
    "vigilancia sanitaria",
    "sanitarista",
    "saude da familia",
    "secretaria de saude",
    "secretaria municipal de saude",
    "secretaria estadual de saude",
    "ministerio da saude",
    "area da saude",
    "area de saude",
    "profissional de saude",
    "tecnico de saude",
    "tecnica de saude",
    "tecnico em saude",
    "tecnica em saude",
    "residencia medica",
    "residencia multiprofissional",
    "multiprofissional",
    "oficial medico",
    "oficial odont",
    "servico de saude",
    "hemocentro",
    "hemoterapia",
    "banco de sangue",
    "pronto socorro",
    "pronto atendimento",
    "areas de saude",
    "areas da saude",
    "na area da saude",
    "na area de saude",
  ];
  if (clinical.some((c) => blob.includes(c))) return true;

  if (CONCURSO_NON_HEALTH_TOKEN_RE.test(` ${blob} `)) return false;
  if (CONCURSO_NON_HEALTH_PHRASES.some((p) => blob.includes(p))) return false;
  // Sem cargo/órgão clínico explícito: rejeita (ex.: "vários cargos" genérico).
  return false;
}

/**
 * Duplicate copy (aggregator copy or repost) -> slug of the open job it duplicates, so the old URL can
 * redirect permanently instead of showing the closed page. Target: the job named in reviewReason
 * ("Duplicado de source:sourceId"), else an open job with the same dedupeHash.
 * null when the slug is not a duplicate or the original is no longer open (then «Vaga encerrada»).
 * (Função de e8f9864, recuperacao/br-17dez; ordem combinada a 15/12: redirect → encerrada → 410 aos 7 dias.)
 */
export async function getDuplicateRedirectSlug(slug: string): Promise<string | null> {
  const { bySlug, active } = await getDerivedJobsCache();
  const match = lookupStoredJob(bySlug, slug);
  if (!match || match.status !== "duplicate") return null;
  const named = /^(?:Internal duplicate of|Duplicate of|Duplicado interno de|Duplicado de|Duplicato interno di|Duplicato di) ([^:\s]+):(\S+)$/.exec(match.reviewReason || "");
  const others = active.filter((job) => job.slug !== match.slug);
  const target =
    (named && others.find((job) => job.source === named[1] && job.sourceId === named[2])) ||
    others.find((job) => job.dedupeHash === match.dedupeHash);
  return target ? target.slug : null;
}

export async function getJobCard(slug: string) {
  const found = await getStoredJobBySlugIncludingExpired(slug);
  if (!found) return null;
  const { canonicalOf, companyNames } = await getDerivedJobsCache();
  const card = toJobCard(found.job);
  const company = companyNames.get(card.company);
  return {
    job: company ? { ...card, company } : card,
    expired: found.expired,
    canonicalSlug: found.expired ? undefined : canonicalOf.get(found.job.slug),
  };
}

export type IngestJobInput = {
  title: string;
  company: string;
  location_district: string;
  location_concelho?: string | null;
  profession: string;
  specialty?: string | null;
  sector: "publico" | "privado" | "ipss";
  contract_type?: string | null;
  description: string;
  requirements?: string | null;
  salary?: string | null;
  application_url: string;
  source: string;
  source_id: string;
  published_at?: string | null;
  expires_at?: string | null;
  status?: StoredJob["status"];
  review_reason?: string | null;
};

export function ingestJobs(...args: Parameters<typeof ingestJobsUnlocked>) {
  return withJobsFileLock("ingest", () => ingestJobsUnlocked(...args));
}

export type IngestOptions = {
  /**
   * O scraper garante que a lista é completa (ex.: API que devolve só os editais
   * abertos): expira as vagas em falta mesmo quando o lote é pequeno.
   */
  authoritative?: boolean;
};

async function ingestJobsUnlocked(
  source: string,
  incoming: IngestJobInput[],
  options: IngestOptions = {},
) {
  const file = await readFileJobs();
  const now = new Date().toISOString();
  const bySourceId = new Map(
    file.jobs
      .filter((job) => job.source === source)
      .map((job) => [`${job.source}:${job.sourceId}`, job] as const),
  );
  const byHash = new Map(file.jobs.map((job) => [job.dedupeHash, job] as const));
  // Slugs já usados por OUTRAS vagas: uma vaga nova com o mesmo slug truncado recebe um sufixo único.
  const usedSlugs = new Set(file.jobs.map((job) => job.slug));

  let created = 0;
  let updated = 0;
  let ignored = 0;
  let review = 0;

  for (const item of incoming) {
    const title = shortenJobTitle(item.title?.trim() || "");
    const company = item.company?.trim();
    const district = item.location_district?.trim();
    const applicationUrl = item.application_url?.trim();
    const sourceId = String(item.source_id || "").trim();

    if (!title || !company || !district || !applicationUrl || !sourceId) {
      ignored += 1;
      continue;
    }

    const dedupeHash = makeDedupeHash(title, company, district);
    const existingSameSource = bySourceId.get(`${source}:${sourceId}`);
    const existingHash = byHash.get(dedupeHash);
    const description = cleanDescription(item.description?.trim() || title);
    const profession =
      !item.profession?.trim() || item.profession.trim() === "Outros"
        ? guessProfession(title, item.profession?.trim() || "Outros")
        : item.profession.trim();
    const incomplete = !description || description.length < 40 || !profession;

    let status: StoredJob["status"] =
      item.status || (incomplete ? "pending_review" : "published");
    let reviewReason = item.review_reason || null;

    if (!existingSameSource && existingHash) {
      const hashIsLive =
        existingHash.status === "published" ||
        existingHash.status === "pending_review";
      if (existingHash.source !== source && hashIsLive) {
        status = "duplicate";
        reviewReason = `Duplicado de ${existingHash.source}:${existingHash.sourceId}`;
      } else if (
        existingHash.source === source &&
        existingHash.sourceId !== sourceId &&
        hashIsLive
      ) {
        // Mesma fonte, mesmo título/empresa/distrito, IDs de origem diferentes
        // (ex.: CUF republica a mesma vaga com outro sourceId).
        status = "duplicate";
        reviewReason = `Duplicado interno de ${existingHash.source}:${existingHash.sourceId}`;
      }
    }

    if (status === "pending_review") review += 1;

    const slugBase = buildJobSlug(title, company, sourceId);
    const existingSlug = existingSameSource?.slug;
    let slug =
      existingSlug && !slugNeedsRepair(existingSlug) ? existingSlug : slugBase;
    if (!existingSameSource && usedSlugs.has(slug)) {
      // Colisão com outra vaga (slug truncado): sufixo estável de 8 caracteres da origem.
      const suffix = createHash("sha256").update(`${source}:${sourceId}`).digest("hex").slice(0, 8);
      slug = `${slug.slice(0, 91).replace(/-+$/, "")}-${suffix}`;
    }

    // PCI: não republicar off-topic soft-expired nem aceitar retítulos judiciais.
    if (source === "pci_concursos") {
      const evidence = description.slice(0, 2500);
      const healthOk = looksLikeHealthConcurso(
        title,
        company,
        evidence,
        existingSlug || slugBase,
      );
      if (!healthOk) {
        status = "expired";
        reviewReason =
          reviewReason || "Fora da saúde (tribunal/concurso off-topic)";
      } else if (
        existingSameSource?.status === "expired" &&
        /fora da sa[uú]de|tribunal|off-topic|judici/i.test(
          existingSameSource.reviewReason || "",
        )
      ) {
        // Enrich/re-scrape não ressuscita off-topic já expirado.
        status = "expired";
        reviewReason = existingSameSource.reviewReason;
      }
    }

    const next: StoredJob = {
      id: existingSameSource?.id || crypto.randomUUID(),
      slug,
      title,
      company,
      locationDistrict: district,
      locationConcelho: item.location_concelho?.trim() || null,
      profession,
      specialty: item.specialty?.trim() || null,
      sector: item.sector,
      contractType: item.contract_type?.trim() || null,
      description,
      requirements: item.requirements?.trim() || null,
      salary: item.salary?.trim() || null,
      applicationUrl,
      source,
      sourceId,
      dedupeHash,
      status,
      reviewReason,
      publishedAt: ingestPublishedAt(
          item.published_at,
          existingSameSource?.publishedAt,
          existingSameSource?.createdAt || now,
        ),
      expiresAt: normalizeExpiresAt(
        item.expires_at,
        ingestPublishedAt(
          item.published_at,
          existingSameSource?.publishedAt,
          existingSameSource?.createdAt || now,
        ),
      ),
      lastSeenAt: now,
      createdAt: existingSameSource?.createdAt || now,
      updatedAt: now,
    };

    if (existingSameSource) {
      const index = file.jobs.findIndex((job) => job.id === existingSameSource.id);
      file.jobs[index] = next;
      updated += 1;
    } else {
      file.jobs.push(next);
      usedSlugs.add(next.slug);
      created += 1;
      bySourceId.set(`${source}:${sourceId}`, next);
      byHash.set(dedupeHash, next);
    }
  }

  // Soft-expire jobs from this source that disappeared from the latest scrape.
  // Skip when the payload looks like a partial repair (ex.: 1 job) so we do not
  // wipe the board — only full-ish scrapes may expire missing IDs.
  const existingPublished = file.jobs.filter(
    (job) => job.source === source && job.status === "published",
  ).length;
  const shouldExpireMissing =
    (options.authoritative === true && incoming.length > 0) ||
    incoming.length >= Math.max(5, Math.floor(existingPublished * 0.5));
  if (shouldExpireMissing) {
    const seen = new Set(incoming.map((item) => String(item.source_id)));
    for (const job of file.jobs) {
      if (
        job.source === source &&
        job.status === "published" &&
        !seen.has(job.sourceId)
      ) {
        job.status = "expired";
        job.updatedAt = now;
      }
    }
  }

  // 25y: fonte a 0 → vagas dela não vistas há > 7 dias; qualquer vaga não vista há > 30 dias (ver unseen-expiry.ts).
  expireLongUnseen(file.jobs, source, incoming.length === 0, now);
  file.updatedAt = now;
  await writeJobsFile(file);

  return {
    source,
    created,
    updated,
    ignored,
    review,
    total: file.jobs.filter((job) => job.status === "published").length,
  };
}

export function reclassifyOutrosProfessions(...args: Parameters<typeof reclassifyOutrosProfessionsUnlocked>) {
  return withJobsFileLock("reclassify", () => reclassifyOutrosProfessionsUnlocked(...args));
}

async function reclassifyOutrosProfessionsUnlocked() {
  const file = await readFileJobs();
  let changed = 0;
  const now = new Date().toISOString();
  for (const job of file.jobs) {
    if (job.status !== "published" && job.status !== "pending_review") continue;
    if (isClosedNoticeTitle(job.title) && job.status === "published") {
      job.status = "expired";
      job.updatedAt = now;
      changed += 1;
      continue;
    }
    // Sempre a partir do título — sem fallback para a categoria atual.
    const next = guessProfession(job.title, "Outros");
    if (!next || next === job.profession) continue;
    job.profession = next;
    job.updatedAt = now;
    changed += 1;
  }
  if (changed > 0) {
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { changed, total: file.jobs.length };
}

/** Soft-expire editais PCI fora da saúde (tribunais, Forças Armadas, etc.). */
export function expireNonHealthConcursos(...args: Parameters<typeof expireNonHealthConcursosUnlocked>) {
  return withJobsFileLock("expire-non-health", () => expireNonHealthConcursosUnlocked(...args));
}

async function expireNonHealthConcursosUnlocked() {
  const file = await readFileJobs();
  let changed = 0;
  const now = new Date().toISOString();
  for (const job of file.jobs) {
    if (job.source !== "pci_concursos") continue;
    if (job.status !== "published" && job.status !== "pending_review") continue;
    const summary = `${job.description || ""}`.slice(0, 2500);
    if (looksLikeHealthConcurso(job.title, job.company, summary, job.slug)) {
      continue;
    }
    job.status = "expired";
    job.reviewReason =
      job.reviewReason || "Fora da saúde (tribunal/concurso off-topic)";
    job.updatedAt = now;
    changed += 1;
  }
  if (changed > 0) {
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { changed, total: file.jobs.length };
}

/** Encurta títulos burocráticos (concursos públicos) para a função. */
export function shortenPublishedJobTitles(...args: Parameters<typeof shortenPublishedJobTitlesUnlocked>) {
  return withJobsFileLock("shorten-titles", () => shortenPublishedJobTitlesUnlocked(...args));
}

async function shortenPublishedJobTitlesUnlocked() {
  const file = await readFileJobs();
  let changed = 0;
  const now = new Date().toISOString();
  for (const job of file.jobs) {
    if (job.status !== "published" && job.status !== "pending_review") continue;
    const nextTitle = shortenJobTitle(job.title);
    if (!nextTitle || nextTitle === job.title) continue;
    job.title = nextTitle;
    job.dedupeHash = makeDedupeHash(
      nextTitle,
      job.company,
      job.locationDistrict,
    );
    const nextProfession = guessProfession(nextTitle, job.profession || "Outros");
    if (nextProfession) job.profession = nextProfession;
    job.updatedAt = now;
    changed += 1;
  }
  if (changed > 0) {
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { changed, total: file.jobs.length };
}

/** Marca como duplicate vagas published/pending com o mesmo dedupeHash (mantém a mais antiga). */
export function collapseDuplicateHashes(...args: Parameters<typeof collapseDuplicateHashesUnlocked>) {
  return withJobsFileLock("collapse-duplicates", () => collapseDuplicateHashesUnlocked(...args));
}

async function collapseDuplicateHashesUnlocked() {
  const file = await readFileJobs();
  const now = new Date().toISOString();
  const groups = new Map<string, StoredJob[]>();
  for (const job of file.jobs) {
    if (job.status !== "published" && job.status !== "pending_review") continue;
    const list = groups.get(job.dedupeHash) || [];
    list.push(job);
    groups.set(job.dedupeHash, list);
  }

  let collapsed = 0;
  for (const [, list] of groups) {
    if (list.length < 2) continue;
    list.sort((a, b) => {
      const aTime = Date.parse(a.createdAt || a.publishedAt || "") || 0;
      const bTime = Date.parse(b.createdAt || b.publishedAt || "") || 0;
      return aTime - bTime;
    });
    const keep = list[0];
    for (const job of list.slice(1)) {
      job.status = "duplicate";
      job.reviewReason = `Duplicado de ${keep.source}:${keep.sourceId}`;
      job.updatedAt = now;
      collapsed += 1;
    }
  }

  if (collapsed > 0) {
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { collapsed, total: file.jobs.length };
}

export async function getJobStats() {
  const file = await readJobsFile();
  const published = file.jobs.filter((job) => job.status === "published");
  const bySource = published.reduce<Record<string, number>>((acc, job) => {
    acc[job.source] = (acc[job.source] || 0) + 1;
    return acc;
  }, {});
  const byStatus = file.jobs.reduce<Record<string, number>>((acc, job) => {
    acc[job.status] = (acc[job.status] || 0) + 1;
    return acc;
  }, {});
  return {
    updatedAt: file.updatedAt,
    total: file.jobs.length,
    published: published.length,
    pendingReview: byStatus.pending_review || 0,
    hidden: byStatus.hidden || 0,
    expired: byStatus.expired || 0,
    duplicate: byStatus.duplicate || 0,
    bySource,
    byStatus,
  };
}
