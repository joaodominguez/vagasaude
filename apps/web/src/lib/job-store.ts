import { createHash } from "node:crypto";
import { copyFile } from "node:fs/promises";
import path from "node:path";
import {
  assertJobsWritable,
  createJobRepository,
  siteJobsReadonly,
  type JobRepository,
  dataDir,
  type JobsFile as StoredJobsFile,
} from "@/lib/job-repository";
import { normalizeInlineLists } from "@/lib/format-job-text";
import { cmsJobsEnabled, getCmsJobs } from "@/lib/cms-jobs";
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
  /** Concelho tal como veio da fonte (null quando só há distrito). */
  concelho?: string | null;
  sector: "Público" | "Privado" | "IPSS";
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
  ipss: "IPSS",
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

/** Veterinária tem landing própria (antes ia parar a Medicina/Enfermagem). */
function isVeterinaryTitle(title: string) {
  return normalize(title).includes("veterin");
}

export function guessProfession(title: string, fallback = "Outros") {
  const t = normalize(title);
  if (t.includes("veterin")) return "Veterinária";
  // Só títulos que começam por "Formação …" (não texto de descrição).
  if (
    t.length < 70 &&
    t.startsWith("formacao ") &&
    !t.includes("interno") &&
    !t.includes("formacao especifica")
  ) {
    return "Formação";
  }
  // Receção/administração/gestão de clientes numa clínica dentária continua Administrativo
  // (só as funções clínicas vão para Medicina Dentária). Espelha scrapers/common/normalize.py.
  if (
    t.includes("dent") &&
    /rececion|recepcion|administrativ|gestor(a| a)? (de )?(clientes|pacientes)/.test(t) &&
    !/dentista|assistente (de )?(medicina )?dent|auxiliar de medicina dent|higienista|protese/.test(t)
  ) {
    return "Administrativo";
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
    // Medicina Dentária: médicos dentistas, assistentes/auxiliares, higienistas orais e
    // protésicos dentários, todos juntos. Antes de Farmácia/Auxiliares/Medicina.
    [
      [
        "dentari",
        "dentista",
        "odontolog",
        "odontopediatr",
        "ortodont",
        "endodont",
        "periodont",
        "higienista oral",
        "higiene oral",
        "protese dent",
        "protesico dent",
        "protesista dent",
        "tecnico de protese",
        "tecnica de protese",
      ],
      "Medicina Dentária",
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
    [
      [
        "medico",
        "medica ",
        "medicas",
        "medicina geral",
        "medicina interna",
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
  return date.toLocaleDateString("pt-PT");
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

function isPastExpiry(job: StoredJob) {
  if (!job.expiresAt) return false;
  const expires = Date.parse(job.expiresAt);
  return !Number.isNaN(expires) && expires < Date.now();
}

function hasFutureExpiry(job: StoredJob) {
  if (!job.expiresAt) return false;
  const expires = Date.parse(job.expiresAt);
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

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
};

/**
 * Net-Empregos envia alguns títulos com entidades HTML duplamente codificadas
 * ("Operat&#243;rio", "&#128226; NOVO"). Descodifica até 2 níveis.
 */
export function decodeHtmlEntities(text: string) {
  let out = text;
  for (let pass = 0; pass < 2 && /&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(out); pass += 1) {
    out = out.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
      if (code[0] === "#") {
        const n = code[1] === "x" || code[1] === "X"
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
      }
      return NAMED_ENTITIES[code.toLowerCase()] ?? match;
    });
  }
  return out;
}

/** Títulos sem emojis/pictogramas (📢, 🤝, 📍). */
function cleanTitleText(text: string) {
  return decodeHtmlEntities(text)
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function toJobCard(job: StoredJob): JobCardData {
  const description = cleanDescription(job.description);
  const requirements = splitList(job.requirements);
  const descriptionLines = splitList(description);
  // Com requirements reais, "Responsabilidades" usa só o 1.º bloco da
  // descrição (perfil), para não misturar com "Condições oferecidas".
  const profileBlock = description.split(/\n\n+/)[0] || description;
  const responsibilitySource =
    requirements.length > 0 ? splitList(profileBlock) : descriptionLines;
  return {
    slug: job.slug,
    // Também na leitura: vagas ingeridas antes da correção ainda têm "&#243;".
    title: tidyTitleEnd(cleanTitleText(job.title)),
    company: decodeHtmlEntities(job.company),
    district: job.locationDistrict,
    city: job.locationConcelho || job.locationDistrict,
    concelho: job.locationConcelho,
    sector: SECTOR_LABEL[job.sector],
    contract: job.contractType || "A definir",
    profession: isVeterinaryTitle(job.title) ? "Veterinária" : job.profession,
    publishedLabel: publishedLabel(stablePublishedAt(job.publishedAt, job.createdAt)),
    publishedAt: stablePublishedAt(job.publishedAt, job.createdAt),
    firstSeenAt: job.createdAt,
    expiresAt: job.expiresAt,
    lastSeenAt: job.lastSeenAt || job.updatedAt,
    source: job.source,
    sourceId: job.sourceId,
    description,
    requirements:
      requirements.length > 0
        ? requirements
        : descriptionLines.slice(0, 4).length > 0
          ? descriptionLines.slice(0, 4)
          : ["Consulta os detalhes e candidata-te no site da entidade."],
    responsibilities:
      responsibilitySource.slice(0, 5).length > 0
        ? responsibilitySource.slice(0, 5)
        : ["Consultar descrição completa na página da entidade."],
    applicationUrl: job.applicationUrl,
    salary: job.salary,
  };
}

// Cache em memória do ficheiro (2.5 MB+) para não reler/parsear em cada pedido.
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
 * dados (nem em memória nem em disco) cai-se para o jobs.json/jobs.db. Sem o interruptor: ficheiro, como sempre.
 * A escrita (ingest e manutenções) usa readFileJobs(): continua a ler e a escrever só o ficheiro.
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

  const bySlug = new Map<string, StoredJob>();
  for (const job of file.jobs) {
    bySlug.set(job.slug, job);
    const normalized = slugify(job.slug);
    if (normalized && normalized !== job.slug && !bySlug.has(normalized)) {
      bySlug.set(normalized, job);
    }
  }

  const candidates = file.jobs.filter(
    (job) => job.status === "published" && !isClosedNoticeTitle(job.title),
  );
  const active = candidates.filter((job) => !isInactiveByDate(job));
  const canonicalOf = findRepostings(active);
  const listed = active
    .filter((job) => !canonicalOf.has(job.slug))
    .map(toJobCard);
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

/**
 * O scraper do VPS só tem o excerto do RSS do Net-Empregos (~250 caracteres);
 * a descrição completa vem da página de detalhe, corrida fora do VPS. Um
 * excerto curto não substitui uma descrição mais completa da mesma vaga.
 */
const EXCERPT_END = /(?:\.\.\.|…)\s*$/;

function keepFullerDescription(existing: StoredJob | undefined, incoming: string) {
  const current = existing?.description || "";
  // 10/12/2026: só anúncios completos. O anúncio completo substitui sempre um excerto do RSS («...»),
  // mesmo que seja mais curto (anúncios de uma frase ficavam com o excerto e o «envia CV para ---@---»),
  // e um excerto nunca substitui um anúncio completo do Net-Empregos.
  const currentIsExcerpt = EXCERPT_END.test(current);
  const incomingIsExcerpt = EXCERPT_END.test(incoming);
  if (currentIsExcerpt && incoming.trim() && !incomingIsExcerpt) return incoming;
  if (incomingIsExcerpt && current.trim() && !currentIsExcerpt && existing?.source === "net_empregos") return current;
  if (current.length <= incoming.length || incoming.length >= 400) return incoming;
  const head = normalize(incoming.replace(/(?:\.\.\.|…)\s*$/, "")).slice(0, 60);
  const sameText = Boolean(head) && normalize(current).includes(head);
  return sameText || existing?.source === "net_empregos" ? current : incoming;
}

const EXCERPT_HOLD_PREFIX = "Aguarda o anúncio completo";

/** Agregadores: perdem para a mesma vaga publicada pelo próprio empregador. */
const AGGREGATOR_SOURCES = new Set(["net_empregos", "sapo_emprego", "iefp"]);

export function ingestJobs(...args: Parameters<typeof ingestJobsUnlocked>) {
  return withJobsFileLock("ingest", () => ingestJobsUnlocked(...args));
}

export type IngestOptions = {
  /** false: o scraper sabe que o lote está incompleto (não expirar as ausentes). */
  expireMissing?: boolean;
  /** A lista é completa mesmo sendo pequena (expira as ausentes com qualquer lote > 0). */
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
  // Vagas vivas publicadas pelo próprio empregador (não agregador), por hash.
  const employerHashes = new Set(
    file.jobs
      .filter(
        (job) =>
          !AGGREGATOR_SOURCES.has(job.source) &&
          (job.status === "published" || job.status === "pending_review"),
      )
      .map((job) => job.dedupeHash),
  );

  let created = 0;
  let updated = 0;
  let ignored = 0;
  let review = 0;

  for (const item of incoming) {
    const title = shortenJobTitle(cleanTitleText(item.title || ""));
    const company = decodeHtmlEntities(item.company || "").trim();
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
    const description = keepFullerDescription(
      existingSameSource,
      cleanDescription(decodeHtmlEntities(item.description || "").trim() || title),
    );
    const profession = isVeterinaryTitle(title)
      ? "Veterinária"
      : !item.profession?.trim() || item.profession.trim() === "Outros"
        ? guessProfession(title, item.profession?.trim() || "Outros")
        : item.profession.trim();
    const incomplete = !description || description.length < 40 || !profession;

    let status: StoredJob["status"] =
      item.status || (incomplete ? "pending_review" : "published");
    let reviewReason = item.review_reason || null;

    // Net-Empregos só com excerto: vaga nova fica em espera, mas uma vaga que já
    // estava publicada nunca é despublicada por causa disto.
    if (
      status === "pending_review" &&
      reviewReason?.startsWith(EXCERPT_HOLD_PREFIX) &&
      existingSameSource?.status === "published"
    ) {
      status = "published";
      reviewReason = null;
    }

    if (!existingSameSource && existingHash) {
      const hashIsLive =
        existingHash.status === "published" ||
        existingHash.status === "pending_review";
      if (
        existingHash.source !== source &&
        hashIsLive &&
        AGGREGATOR_SOURCES.has(existingHash.source) &&
        !AGGREGATOR_SOURCES.has(source)
      ) {
        // A vaga existia via agregador; a do empregador (descrição completa,
        // candidatura direta) passa a principal e a cópia fica duplicada.
        existingHash.status = "duplicate";
        existingHash.reviewReason = `Duplicado de ${source}:${sourceId}`;
        existingHash.updatedAt = now;
      } else if (existingHash.source !== source && hashIsLive) {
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

    if (
      AGGREGATOR_SOURCES.has(source) &&
      status !== "duplicate" &&
      employerHashes.has(dedupeHash)
    ) {
      // Cópia de agregador de uma vaga que o empregador publica diretamente.
      status = "duplicate";
      reviewReason = "Duplicado de vaga publicada pelo empregador";
    }

    if (status === "pending_review") review += 1;

    const slugBase = buildJobSlug(title, company, sourceId);
    const existingSlug = existingSameSource?.slug;
    const slug =
      existingSlug && !slugNeedsRepair(existingSlug) ? existingSlug : slugBase;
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
      requirements: item.requirements
        ? decodeHtmlEntities(item.requirements).trim() || null
        : null,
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
      expiresAt: item.expires_at || null,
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
      created += 1;
      bySourceId.set(`${source}:${sourceId}`, next);
      byHash.set(dedupeHash, next);
    }
  }

  // Soft-expire jobs from this source that disappeared from the latest scrape.
  // Não com lotes parciais (no ES, a 2026-11-06, o SNE devolveu 5 ofertas em vez de ~870
  // e expiraram todas as outras): só com lote > 0 e >= metade das publicadas da fonte
  // (ou lista declarada completa). Com lote parcial, as ausentes há >3 dias expiram na mesma.
  const existingPublished = file.jobs.filter(
    (job) => job.source === source && job.status === "published",
  ).length;
  const shouldExpireMissing =
    options.expireMissing !== false &&
    incoming.length > 0 &&
    (options.authoritative === true ||
      incoming.length >= Math.floor(existingPublished * 0.5));
  const staleBefore = Date.now() - 3 * 24 * 3600 * 1000;
  if (incoming.length > 0) {
    const seen = new Set(incoming.map((item) => String(item.source_id)));
    for (const job of file.jobs) {
      if (job.source !== source || job.status !== "published" || seen.has(job.sourceId)) continue;
      const lastSeen = Date.parse(job.lastSeenAt || job.updatedAt || "");
      if (shouldExpireMissing || (!Number.isNaN(lastSeen) && lastSeen < staleBefore)) {
        job.status = "expired";
        job.updatedAt = now;
      }
    }
  }

  // 25y: fonte a 0 → vagas dela não vistas há > 7 dias; qualquer vaga não vista há > 30 dias (ver unseen-expiry.ts).
  expireLongUnseen(file.jobs, source, incoming.length === 0 && options.expireMissing !== false, now);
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
    // Sempre a partir do título — sem fallback para a categoria actual.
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

export const MEDICINA_DENTARIA = "Medicina Dentária";

export type DentariaReclassifyResult = {
  dryRun: boolean;
  changed: number;
  total: number;
  /** "Medicina → Medicina Dentária" → nº de vagas (todos os estados). */
  transitions: Record<string, number>;
  /** Só as vagas publicadas / em revisão (as visíveis no site). */
  transitionsPublished: Record<string, number>;
  backup: string | null;
};

/** Reclassifica para "Medicina Dentária" as vagas (qualquer estado) cujo título cai nessa regra.
 * Só mexe em `profession` (nunca em slug/título/estado); com `apply` grava pelo repositório
 * (jobs.db e jobs.json espelhados) depois de copiar o jobs.json. Idempotente. */
export function reclassifyDentaria(...args: Parameters<typeof reclassifyDentariaUnlocked>) {
  return withJobsFileLock("reclassify-dentaria", () => reclassifyDentariaUnlocked(...args));
}

async function reclassifyDentariaUnlocked({ apply }: { apply: boolean }): Promise<DentariaReclassifyResult> {
  const file = await readFileJobs();
  const now = new Date().toISOString();
  const transitions: Record<string, number> = {};
  const transitionsPublished: Record<string, number> = {};
  let changed = 0;
  for (const job of file.jobs) {
    if (job.profession === MEDICINA_DENTARIA) continue;
    if (guessProfession(job.title, "Outros") !== MEDICINA_DENTARIA) continue;
    // OralMED mantém receção/gestão/coordenação fora da dentária (ver scrapers/sources/oralmed.py).
    if (job.source === "oralmed" && !/assistente (de )?(medicina )?dent/.test(normalize(job.title)) && /gestao de unidade|coordenacao|rececao|rececion|gestao de pacientes/.test(normalize(job.title))) continue;
    const key = `${job.profession} → ${MEDICINA_DENTARIA}`;
    transitions[key] = (transitions[key] ?? 0) + 1;
    const visible = job.status === "published" || job.status === "pending_review";
    if (visible) transitionsPublished[key] = (transitionsPublished[key] ?? 0) + 1;
    changed += 1;
    if (!apply) continue;
    job.profession = MEDICINA_DENTARIA;
    if (visible) job.updatedAt = now;
  }
  let backup: string | null = null;
  if (apply && changed > 0) {
    const stamp = now.replace(/[-:T]/g, "").slice(0, 14);
    const jsonPath = path.join(dataDir(), "jobs.json");
    backup = `${jsonPath}.bak-pre-dentaria-${stamp}`;
    try {
      await copyFile(jsonPath, backup);
    } catch {
      backup = null; // modo sqlite puro: sem jobs.json
    }
    file.updatedAt = now;
    await writeJobsFile(file);
  }
  return { dryRun: !apply, changed, total: file.jobs.length, transitions, transitionsPublished, backup };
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
