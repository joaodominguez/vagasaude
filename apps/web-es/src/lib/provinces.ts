import type { Job } from "@/lib/jobs";

/**
 * México no tiene landings de segundo nivel (estado → municipio) en esta fase:
 * se mantienen las firmas del código base para no tocar las páginas, pero sin datos.
 * Si más adelante hay volumen, aquí iría el catálogo de municipios INEGI por estado.
 */
export const PROVINCES_BY_REGION: Record<string, readonly string[]> = {};

export function normalizeKey(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function provinceSlug(province: string) {
  return normalizeKey(province).replace(/ /g, "-");
}

export function regionHasProvinces(region: string | null | undefined) {
  return Boolean(region && PROVINCES_BY_REGION[region]);
}

export function provinceFromSlug(region: string, slug: string) {
  void region;
  void slug;
  return null;
}

export function provinceOfJob(job: Pick<Job, "city" | "district">): string | null {
  void job;
  return null;
}

export function jobProvince(job: Job): string | null {
  void job;
  return null;
}
