/**
 * C3 (03/12): vacantes del Sistema Nacional de Empleo (fuente «sne»). Llegan sin empresa (anonimizadas
 * por el SNE) y con el título de la ocupación del catálogo CNO en plural («Enfermeros de cuidados
 * generales — Coín», «Fisioterapeutas, en general — El Ejido»). Funciones puras para presentarlas como
 * un puesto («Enfermero/a de cuidados generales», «Fisioterapeuta») en el H1, las tarjetas, el <title> y
 * el JSON-LD. No cambian slug, URL ni datos: el `job.title` original sigue siendo la fuente de verdad.
 */

type SneJobLike = {
  source?: string | null;
  title: string;
  city?: string | null;
  description?: string | null;
};

export function isSneJob(job: { source?: string | null }): boolean {
  return job.source === "sne";
}

/** Ocupaciones CNO que no salen bien con la regla general. */
const CNO_SPECIAL: Record<string, string> = {
  "medicos, medicina general": "Médico/a de medicina general",
  "medicos de familia": "Médico/a de familia",
};

const STOP_WORDS = new Set(["de", "del", "en", "para", "con", "a", "la", "el", "per"]);
/** «Dos auxiliares…», «Tres auxiliares…»: el número de plazas es información, se deja tal cual. */
const COUNT_WORDS = new Set(["dos", "tres", "cuatro", "cinco", "seis", "varios", "varias"]);

function fold(text: string): string {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** «Enfermeros» → «Enfermero/a», «Auxiliares» → «Auxiliar», «Fisioterapeutas» → «Fisioterapeuta». */
function singularWord(word: string): string {
  // «Enfermeros/as», «Médicos/as» → «Enfermero/a»; «Gerocultores/as» → «Gerocultor/a».
  const both = word.match(/^(.+?)(os|es)\/(?:as|a)$/i);
  if (both) return both[2].toLowerCase() === "os" ? `${both[1]}o/a` : `${both[1]}/a`;
  if (word.includes("/")) return word; // «Gerocultors/res», «y/u»: tal cual
  if (/[stc]es$/i.test(word)) return word.slice(0, -1); // «forenses» → «forense»
  if (/[rlnd]es$/i.test(word)) return word.slice(0, -2);
  if (/os$/i.test(word)) return `${word.slice(0, -1)}/a`;
  if (/as$/i.test(word)) return word.slice(0, -1);
  return word;
}

/**
 * Puesto en singular a partir del título CNO del SNE. Solo actúa cuando la primera palabra está en
 * plural; los títulos ya escritos como puesto («Enfermero/a», «Terapeuta ocupacional») no cambian.
 */
export function sneRoleTitle(title: string): string {
  const occupation = title.replace(/\s+[—–-]\s+[^—–]+$/, "").trim();
  const special = CNO_SPECIAL[fold(occupation)];
  if (special) return special;
  const base = occupation.replace(/,\s*en general$/i, "").trim();
  const words = base.split(/\s+/).filter(Boolean);
  if (words.length === 0 || !/s$/i.test(words[0]) || COUNT_WORDS.has(fold(words[0]))) return base || title;
  let plural = true;
  const out = words.map((word) => {
    if (!plural) return word;
    if (STOP_WORDS.has(word.toLowerCase())) {
      plural = false;
      return word;
    }
    if (/,$/.test(word)) {
      plural = false;
      return `${singularWord(word.slice(0, -1))},`;
    }
    return singularWord(word);
  });
  const role = out.join(" ").trim();
  return role.charAt(0).toLocaleUpperCase("es-MX") + role.slice(1);
}

/** Título a mostrar (H1, tarjetas): el puesto para el SNE; `null` para las demás fuentes. */
export function sneDisplayTitle(job: SneJobLike): string | null {
  return isSneJob(job) ? sneRoleTitle(job.title) : null;
}

/** «Fisioterapeuta en El Ejido (vacante vía SNE)» para el <title>. */
export function sneMetaTitle(job: SneJobLike): string {
  const role = sneRoleTitle(job.title);
  return job.city ? `${role} en ${job.city} (vacante vía SNE)` : `${role} (vacante vía SNE)`;
}

/**
 * Frase de condiciones de la descripción del SNE («Se ofrece contrato laboral indefinido, a jornada
 * parcial…»): sirve de contrato para el employmentType cuando la fuente no trae el campo.
 */
export function sneOfferSentence(description: string | null | undefined): string | null {
  const m = (description ?? "").match(/Se ofrece[^\n]*?(?:\.(?=\s|$)|\n|$)/i);
  return m ? m[0].trim() : null;
}
