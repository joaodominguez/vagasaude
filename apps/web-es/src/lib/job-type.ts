import type { Job } from "@/lib/jobs";
import { SOURCE_META } from "@/lib/sources";

/**
 * Tipo de vacante. "oferta" es el valor por defecto (empleo privado o público
 * sin proceso de convocatoria identificable). Las claves son internas; los
 * labels visibles son los de JOB_TYPE_LABEL.
 */
export type JobType = "convocatoria" | "bolsa" | "traslado" | "temporal" | "oferta";

export const JOB_TYPE_LABEL: Record<JobType, string> = {
  convocatoria: "Convocatoria",
  bolsa: "Bolsa de trabajo",
  traslado: "Cambio de adscripción",
  temporal: "Contratación temporal",
  oferta: "Vacante",
};

/** Tipos que se muestran en /convocatorias (solo empleo público con proceso de convocatoria). */
export const CONVOCATORIAS_TYPES: readonly JobType[] = ["convocatoria", "bolsa", "traslado"];

/** Fuentes que publican exclusivamente empleo público aunque el sector no llegue informado. */
const PUBLIC_SOURCES = new Set(["dof", "imss", "imss-bienestar", "issste", "ssa"]);

function norm(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function isPublicJob(job: Pick<Job, "sector" | "source">) {
  if (job.sector === "Público") return true;
  const source = job.source?.toLowerCase();
  if (!source) return false;
  return PUBLIC_SOURCES.has(source) || SOURCE_META[source]?.sector === "Público";
}

// Patrones sobre texto normalizado (sin tildes, minúsculas).
const TRASLADO_RE =
  /cambios? de (adscripcion|centro de trabajo|plaza)|permutas?|movilidad (interna|voluntaria)|concurso de (traslados?|movilidad)|traslado(s)? (voluntario|de personal)/;
const BOLSA_RE =
  /bolsa(s)? (unica )?de (trabajo|empleo|contratacion|personal)|bolsa abierta|lista(s)? de (espera|reserva|contratacion)/;
const CONVOCATORIA_RE =
  /\bconvocatorias?\b|concurso(s)? de (ingreso|seleccion|oposicion)|concurso[- ]oposicion|examen(es)? de (oposicion|seleccion|ingreso)|proceso(s)? de (seleccion|reclutamiento) (publico|abierto)|proceso(s)? selectivo(s)?|\bplazas? (vacantes? )?(de base|de confianza)|reclutamiento (masivo|nacional)|jornada(s)? de reclutamiento|\bresidencias? medicas?\b/;
const TEMPORAL_RE =
  /contratacion (temporal|eventual)|contrato (temporal|eventual|por honorarios)|\bhonorarios\b|\beventual(es)?\b|suplencias?|\bsuplente(s)?\b|interinato|\binterin[oa]s?\b|sustitucion/;

/**
 * Clasifica la vacante por tipo. Solo el empleo público puede ser convocatoria,
 * bolsa, traslado o contratación temporal; el resto es siempre "oferta".
 *
 * 1. Títulos nuevos: empiezan por la palabra de tipo ("Convocatoria …",
 *    "Bolsa de trabajo …", "Cambio de adscripción …", "Contratación temporal …").
 * 2. Títulos largos oficiales (DOF, IMSS, ISSSTE, servicios estatales): patrones en el título.
 * 3. Último recurso: patrones fuertes en el arranque de la descripción y, para
 *    fuentes de listas de contratación, el tipo de la fuente.
 * Orden de prioridad: traslado > bolsa > convocatoria > temporal, porque un
 * título de cambio de adscripción o bolsa puede mencionar «plazas de base».
 */
export function classifyJob(
  job: Pick<Job, "title" | "description" | "sector" | "source">,
): JobType {
  const cached = typeCache.get(job);
  if (cached) return cached;
  const type = classifyUncached(job);
  typeCache.set(job, type);
  return type;
}

const typeCache = new WeakMap<object, JobType>();

function classifyUncached(
  job: Pick<Job, "title" | "description" | "sector" | "source">,
): JobType {
  if (!isPublicJob(job)) return "oferta";

  const title = norm(job.title);

  // 1) Prefijo explícito.
  if (/^convocatorias?\b/.test(title)) return "convocatoria";
  if (/^bolsas? de (empleo|trabajo)\b/.test(title)) return "bolsa";
  if (/^(cambios? de adscripcion|concurso(s)? de (traslados?|movilidad))\b/.test(title)) return "traslado";
  if (/^contratacion (temporal|eventual)\b/.test(title)) return "temporal";

  // 2) Título oficial largo.
  const byTitle = matchPatterns(title);
  if (byTitle) return byTitle;

  // 3) Descripción (solo el arranque, para evitar menciones incidentales).
  const lead = norm(job.description).slice(0, 400);
  const byLead = matchPatterns(lead, true);
  if (byLead) return byLead;

  // 4) Fuente de listas de contratación temporal (p. ej. una bolsa de trabajo estatal).
  const sourceName = norm(SOURCE_META[job.source?.toLowerCase() ?? ""]?.name ?? "");
  if (/listas? de contratacion temporal/.test(sourceName)) return "temporal";

  return "oferta";
}

function matchPatterns(text: string, strictOnly = false): JobType | null {
  if (TRASLADO_RE.test(text)) return "traslado";
  if (strictOnly) {
    if (/bolsa(s)? de (empleo|trabajo)\b/.test(text)) return "bolsa";
    // En la descripción solo vale lo inequívoco.
    if (/proceso(s)? selectivo(s)?|concurso de (ingreso|seleccion)|\bconvocatoria(s)?\b/.test(text)) {
      return "convocatoria";
    }
    return null;
  }
  if (BOLSA_RE.test(text)) return "bolsa";
  if (CONVOCATORIA_RE.test(text)) return "convocatoria";
  if (TEMPORAL_RE.test(text)) return "temporal";
  return null;
}

/** ¿Pertenece a /convocatorias? (convocatoria, bolsa de trabajo o cambio de adscripción públicos). */
export function isConvocatoriaJob(job: Pick<Job, "title" | "description" | "sector" | "source">) {
  return CONVOCATORIAS_TYPES.includes(classifyJob(job));
}
