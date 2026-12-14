/**
 * Anunciante anónimo do Net-Empregos (empresa «Anónimo»/«Anónima»). Publica-se desde 14/12/2026 (decisão do
 * utilizador, como na Educação PT a 04/12) com o rótulo «Entidade não divulgada» em todo o lado: página, cartões,
 * título, JSON-LD e imagem de partilha; nunca página de empresa nem logótipo.
 * Módulo sem imports de propósito: é usado por job-display, seo e employers sem criar ciclos.
 */
const ANONYMOUS_COMPANY_RE = /^an[oó]nim[oa]s?$/i;
export const ANONYMOUS_COMPANY_LABEL = "Entidade não divulgada";

export function isAnonymousCompany(company: string | null | undefined): boolean {
  return ANONYMOUS_COMPANY_RE.test((company ?? "").trim());
}

/** Nome da empresa para títulos, metadados e JSON-LD: só muda o anónimo (os outros nomes ficam como estão). */
export function publicCompanyName(company: string | null | undefined): string {
  return isAnonymousCompany(company) ? ANONYMOUS_COMPANY_LABEL : (company ?? "");
}
