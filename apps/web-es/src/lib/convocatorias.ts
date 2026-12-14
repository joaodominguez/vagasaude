import type { Metadata } from "next";
import type { Job } from "@/lib/jobs";
import { toCategorySlug, isKnownProfession, isKnownDistrict, districtFromSlug, professionFromSlug } from "@/lib/categories";
import { classifyJob, isConvocatoriaJob, JOB_TYPE_LABEL, type JobType } from "@/lib/job-type";
import { enLugar } from "@/lib/es-locative";
import { absoluteUrl, SITE_NAME, truncateMeta } from "@/lib/seo";

/** Una sub-landing de profesión existe con ≥1 convocatoria abierta; la de profesión × comunidad, con ≥3. */
export const CONVOCATORIAS_MIN_PROFESSION = 1;
export const CONVOCATORIAS_MIN_COMBO = 3;
/** Tope de tarjetas renderizadas por página (HTML ligero para Googlebot). */
export const CONVOCATORIAS_LIST_CAP = 60;

const isOposProfession = (profession: string) =>
  profession !== "Otros" && isKnownProfession(profession);

export type ConvocatoriaItem = { job: Job; type: JobType };

export function convocatoriasPath(
  profession?: string | null,
  district?: string | null,
) {
  if (profession && district) {
    return `/convocatorias/${toCategorySlug(profession)}/${toCategorySlug(district)}`;
  }
  if (profession) return `/convocatorias/${toCategorySlug(profession)}`;
  return "/convocatorias";
}

/** Convocatorias abiertas de empleo público (convocatoria, bolsa, concurso de traslados), recientes primero. */
export function listConvocatorias(jobs: Job[]): ConvocatoriaItem[] {
  const cached = listCache.get(jobs);
  if (cached) return cached;
  const list = buildConvocatorias(jobs);
  listCache.set(jobs, list);
  return list;
}

const listCache = new WeakMap<Job[], ConvocatoriaItem[]>();

/** ¿Existe /convocatorias/<profesión> para esta profesión? (≥1 convocatoria abierta). */
export function hasConvocatoriaLanding(items: ConvocatoriaItem[], profession: string) {
  return (
    isOposProfession(profession) &&
    items.some(({ job }) => job.profession === profession)
  );
}

function buildConvocatorias(jobs: Job[]): ConvocatoriaItem[] {
  return jobs
    .filter(isConvocatoriaJob)
    .map((job) => ({ job, type: classifyJob(job) }))
    .sort(
      (a, b) =>
        b.job.publishedAt.localeCompare(a.job.publishedAt) ||
        a.job.title.localeCompare(b.job.title, "es"),
    );
}

export function filterConvocatorias(
  items: ConvocatoriaItem[],
  profession: string | null,
  district: string | null,
) {
  return items.filter(
    ({ job }) =>
      (!profession || job.profession === profession) &&
      (!district || job.district === district),
  );
}

export function countBy<T>(values: T[]) {
  const map = new Map<T, number>();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  return [...map.entries()].sort(
    (a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "es"),
  );
}

export function convocatoriasProfessions(items: ConvocatoriaItem[]) {
  return countBy(items.map(({ job }) => job.profession).filter(isOposProfession));
}

export function convocatoriasDistricts(items: ConvocatoriaItem[]) {
  return countBy(items.map(({ job }) => job.district).filter(isKnownDistrict));
}

export function professionLower(profession: string) {
  return profession.toLowerCase();
}

export type ConvocatoriaRef = {
  profession: string | null;
  district: string | null;
  path: string;
  count: number;
};

/** Páginas de /convocatorias que deben existir (hub excluido): profesión con ≥1 y combo con ≥3. */
export function listEligibleConvocatorias(items: ConvocatoriaItem[]): ConvocatoriaRef[] {
  const refs: ConvocatoriaRef[] = [];
  for (const [profession, count] of convocatoriasProfessions(items)) {
    if (count < CONVOCATORIAS_MIN_PROFESSION) continue;
    refs.push({ profession, district: null, path: convocatoriasPath(profession), count });
    const subset = filterConvocatorias(items, profession, null);
    for (const [district, n] of convocatoriasDistricts(subset)) {
      if (n < CONVOCATORIAS_MIN_COMBO) continue;
      refs.push({ profession, district, path: convocatoriasPath(profession, district), count: n });
    }
  }
  return refs;
}

export function resolveConvocatoriaSegments(a?: string, b?: string) {
  const profession = a ? professionFromSlug(a) : null;
  if (a && (!profession || !isOposProfession(profession))) return null;
  const district = b ? districtFromSlug(b) : null;
  if (b && !district) return null;
  return { profession, district };
}

/** Titulación habitual (orientativa) para el bloque FAQ de cada profesión. */
const PROFESSION_REQUIREMENT: Record<string, string> = {
  Enfermería:
    "Para las plazas de enfermería suele pedirse título y cédula profesional de la licenciatura en enfermería (o técnico en enfermería, según la categoría); las plazas de enfermería especialista piden además el diploma de la especialidad.",
  Medicina:
    "Para las plazas de medicina suele pedirse título y cédula profesional de médico cirujano y, en las plazas de médico especialista, el diploma de la especialidad y su cédula.",
  Fisioterapia:
    "Para las plazas de fisioterapia suele pedirse título y cédula profesional de la licenciatura en fisioterapia o terapia física.",
};

export function buildConvocatoriasFaq(
  items: ConvocatoriaItem[],
  profession: string | null,
  district: string | null,
) {
  const what = profession ? `de ${professionLower(profession)}` : "del sector salud";
  const where = district ? ` ${enLugar(district)}` : "";
  const total = items.length;
  const faq: Array<{ q: string; a: string }> = [
    {
      q: `¿Cuántas convocatorias y bolsas de trabajo ${what} hay abiertas${where}?`,
      a: `Ahora mismo hay ${total} ${total === 1 ? "convocatoria abierta" : "convocatorias abiertas"} en ${SITE_NAME}. La lista se actualiza varias veces al día a partir de las fuentes oficiales que consultamos (por ejemplo, el Diario Oficial de la Federación y las páginas de las instituciones de salud).`,
    },
    {
      q: "¿Qué diferencia hay entre convocatoria, bolsa de trabajo y cambio de adscripción?",
      a: "La convocatoria abre un proceso (concurso de ingreso, examen o evaluación) para ocupar una plaza. La bolsa de trabajo es una lista de candidatos para contrataciones temporales o suplencias. El cambio de adscripción permite al personal que ya tiene plaza cambiar de centro de trabajo. Cada institución define sus propias reglas: revisa siempre la convocatoria oficial.",
    },
    {
      q: "¿Dónde se publican las convocatorias?",
      a: "Cada institución (IMSS, IMSS-Bienestar, ISSSTE, Secretaría de Salud, servicios estatales de salud, hospitales e institutos) las publica en su sitio y, a veces, en el Diario Oficial de la Federación. En cada ficha enlazamos a la fuente oficial: allí están las bases, los requisitos y las fechas.",
    },
    {
      q: "¿Cómo me registro en una convocatoria?",
      a: `Abre la convocatoria, lee las bases y usa el enlace a la fuente oficial: el registro se hace siempre en el sitio de la institución convocante, no en ${SITE_NAME}. Las fechas de registro las fija cada convocatoria, así que conviene comprobarlas en las bases.`,
    },
    {
      q: "¿Cómo evito las convocatorias falsas?",
      a: "Registra tus datos solo en sitios oficiales (dominios .gob.mx o del hospital o institución) y desconfía de quien te pida pagos para «asegurar» una plaza. Las instituciones públicas han advertido de convocatorias falsas que circulan en redes sociales: en cada ficha enlazamos solo a la fuente oficial.",
    },
  ];
  if (profession && PROFESSION_REQUIREMENT[profession]) {
    faq.splice(1, 0, {
      q: `¿Qué titulación necesito para las convocatorias ${what}?`,
      a: `${PROFESSION_REQUIREMENT[profession]} Los requisitos exactos dependen de cada convocatoria.`,
    });
  }
  faq.push({
    q: "¿Puedo recibir avisos de nuevas convocatorias?",
    a: "Sí. Crea una alerta gratuita con tu profesión y tu estado y te escribimos por email cuando aparezca una vacante nueva, incluidas convocatorias y bolsas de trabajo.",
  });
  return faq;
}

export function buildConvocatoriasHeading(profession: string | null, district: string | null) {
  if (profession && district) {
    return `Convocatorias de ${professionLower(profession)} ${enLugar(district)}`;
  }
  if (profession) return `Convocatorias de ${professionLower(profession)}`;
  return "Convocatorias y bolsas de trabajo del sector salud";
}

/** El año se calcula al regenerar la página (ISR), no se fija a mano. */
export function currentYear() {
  return new Date().getFullYear();
}

export function buildConvocatoriasMetadata(
  profession: string | null,
  district: string | null,
  count: number,
): Metadata {
  const year = currentYear();
  const n = count === 1 ? "1 convocatoria abierta" : `${count} convocatorias abiertas`;
  const path = convocatoriasPath(profession, district);
  const title =
    profession && district
      ? `Convocatorias de ${professionLower(profession)} ${enLugar(district)} ${year}: ${n}`
      : profession
        ? `Convocatorias de ${professionLower(profession)} ${year}: ${n}`
        : `Convocatorias de salud en México ${year}: ${n}`;
  const description = truncateMeta(
    profession
      ? `${n} de convocatorias y bolsas de trabajo de ${professionLower(profession)}${district ? ` ${enLugar(district)}` : " en México"}, con enlace a las bases oficiales. Actualizadas a diario.`
      : `${n} de convocatorias y bolsas de trabajo del sector salud público (IMSS, IMSS-Bienestar, ISSSTE y servicios estatales), con enlace a las bases oficiales. Filtra por profesión y estado. Actualizado a diario.`,
    160,
  );
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website", siteName: SITE_NAME, locale: "es_MX" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export function buildConvocatoriasItemListJsonLd(
  name: string,
  path: string,
  items: ConvocatoriaItem[],
) {
  const shown = items.slice(0, CONVOCATORIAS_LIST_CAP);
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    url: absoluteUrl(path),
    numberOfItems: shown.length,
    itemListElement: shown.map(({ job }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: absoluteUrl(`/empleo/${job.slug}`),
      name: job.title,
    })),
  };
}

export { JOB_TYPE_LABEL };
