import type { Job } from "@/lib/jobs";

/**
 * Recuperação BR (2026-11-14): só as vagas de saúde vão ao Google.
 *
 * Diagnóstico: o Google rastreava só ~13% das vagas publicadas e ignorava 98% das notificações da
 * Indexing API; 26% do catálogo eram funções não clínicas (call-center, jovem aprendiz, manutenção,
 * cozinha…) e havia ~160 "banco de talentos / cadastro reserva" (o Google desaconselha-os em
 * JobPosting). Estas páginas continuam acessíveis aos visitantes, mas ficam com noindex, sem
 * JobPosting e fora do sitemap (logo, fora da Indexing API), para o rastreio ir para as vagas de saúde.
 *
 * Administrativo (recepção hospitalar, contas médicas…) continua indexável: são vagas reais em
 * unidades de saúde, tal como no PT.
 */
const TALENT_POOL_RE =
  /banco de talentos|cadastro (de )?reserva|banco de curr[ií]culos|talent pool|candidatura espont[aâ]nea/i;

// Nunca são vagas clínicas, mesmo com palavra de saúde no título ("Jovem Aprendiz – Farmácia").
const ALWAYS_EXCLUDE_RE = /jovem aprendiz|\baprendiz\b|estagi[aá]ri|est[aá]gio\b|cozinh|copeir/i;

const NON_CLINICAL_RE =
  /cozinh|copeir|ascensorist|porteir|vigilant|\bvigia\b|eletricist|encanador|pedreir|\bpintor|jardineir|refrigera[cç]|manuten[cç][aã]o predial|oficial de manuten|ajudante de manuten|l[ií]der de manuten|controlador(a)? de acesso|jovem aprendiz|\baprendiz\b|estagi[aá]ri|call[- ]?center|operador(a)? de atendimento|agente de relacionamento|telemarketing|analista de (projetos|reten[cç][aã]o|controladoria|recursos humanos|marketing|sistemas|ti\b)|assistente de controladoria/i;

const HEALTH_HINT_RE =
  /enferm|m[eé]dic|fisioter|farm[aá]c|sa[uú]de|cl[ií]nic|laborat|radiolog|nutri|psic[oó]l|fono|terapeut|biom[eé]dic|odont|socorr|instrumentad|hemodi[aá]l|dentist|cuidador|paciente|assistencial/i;

/**
 * Recuperação BR (2026-11-18): vagas com mais de 90 dias saem do Google (continuam no site).
 *
 * Diagnóstico: 39% das vagas BR publicadas tinham mais de 60 dias e 15% mais de 6 meses (vagas
 * "sempre abertas" da Hapvida, hospitais Pandapé, Rede D'Or), contra 19%/6% no PT. O Google for Jobs
 * dá pouco peso a anúncios antigos e o rastreio BR caiu ~80% (780 → 160 vagas/dia): concentrar o
 * pouco rastreio nas vagas recentes. Data inválida ou ausente → não exclui.
 */
export const MAX_INDEXABLE_AGE_DAYS = 90;

/**
 * Revisão 04/12 (avaliação BR + OK do utilizador «sim, avança com a regra dos 90 dias»): a regra escondia
 * também vagas que continuam abertas na fonte (3 442 a 04/12, ~30% dos cliques das 24 páginas com mais
 * cliques; a queda de impressões começa a 18/11, dia da regra). Agora a idade só conta quando a vaga já
 * não aparece na fonte: vista numa recolha nos últimos LIVE_SEEN_WINDOW_MS → continua indexável.
 */
export const LIVE_SEEN_WINDOW_MS = 3 * 86_400_000;

type AgeFields = { publishedAt?: string | null; lastSeenAt?: string | null };

function isTooOld(job: AgeFields, now: number, seenRef: number): boolean {
  if (!job.publishedAt) return false;
  const time = Date.parse(job.publishedAt);
  if (Number.isNaN(time)) return false;
  if (now - time <= MAX_INDEXABLE_AGE_DAYS * 86_400_000) return false;
  const seen = job.lastSeenAt ? Date.parse(job.lastSeenAt) : NaN;
  if (!Number.isNaN(seen) && seenRef - seen <= LIVE_SEEN_WINDOW_MS) return false;
  return true;
}

/**
 * `seenRef`: momento real para avaliar o lastSeenAt (por omissão `now`). O isSitemapJob avalia a idade
 * daqui a 72 h, mas a recolha da vaga mede-se em relação a agora.
 */
export function isIndexableJob(
  job: Pick<Job, "title" | "profession"> & AgeFields,
  now: number = Date.now(),
  seenRef: number = now,
): boolean {
  if (isTooOld(job, now, seenRef)) return false;
  const title = job.title || "";
  if (TALENT_POOL_RE.test(title) || ALWAYS_EXCLUDE_RE.test(title)) return false;
  if (NON_CLINICAL_RE.test(title) && !HEALTH_HINT_RE.test(title)) return false;
  if (job.profession === "Outros" && !HEALTH_HINT_RE.test(title)) return false;
  return true;
}

/**
 * Margem de segurança do sitemap de vagas (2026-11-20, igual ao ES d999e1a e IT d64e246): o Google lê
 * o jobs.xml até 1 dia depois de gerado (e a cache aguenta até 6 h) e a vaga já pode estar encerrada
 * (noindex) → o GSC reporta "noindex num mapa do site" e a Indexing API gasta quota. Fora do sitemap
 * (e da Indexing API/IndexNow) ficam as vagas cujo prazo cai nas próximas 72 h (incluindo prazos já
 * passados) e as que dentro dessas 72 h deixam de ser indexáveis (ex.: a fazer 90 dias).
 */
export const SITEMAP_MARGIN_MS = 72 * 3_600_000;

export function isSitemapJob(
  job: Pick<Job, "title" | "profession"> & AgeFields & { expiresAt?: string | null },
  now: number = Date.now(),
): boolean {
  const deadline = job.expiresAt ? Date.parse(job.expiresAt) : NaN;
  if (!Number.isNaN(deadline) && deadline <= now + SITEMAP_MARGIN_MS) return false;
  // Indexável agora E daqui a 72 h (a idade só aumenta; títulos/profissão não mudam com o tempo).
  return isIndexableJob(job, now) && isIndexableJob(job, now + SITEMAP_MARGIN_MS, now);
}

/** Profissões clínicas (as "Outros"/"Auxiliares" contam só com pista clínica no título). */
const CLINICAL_PROFESSIONS = new Set([
  "Enfermagem",
  "Medicina",
  "Farmácia",
  "Fisioterapia",
  "Nutrição",
  "Psicologia",
  "Técnico de Saúde",
]);
const CLINICAL_TITLE_RE =
  /enferm|m[eé]dic|fisioter|farm[aá]c|laborat|radiolog|nutri|psic[oó]l|fono|terapeut|biom[eé]dic|odont|socorr|instrumentad|hemodi[aá]l|dentist|cuidador|paciente|assistencial|t[eé]cnic[oa] (de|em) (sa[uú]de|an[aá]lises)/i;

export function isClinicalJob(job: Pick<Job, "title" | "profession">): boolean {
  if (CLINICAL_PROFESSIONS.has(job.profession)) return true;
  return CLINICAL_TITLE_RE.test(job.title || "");
}
