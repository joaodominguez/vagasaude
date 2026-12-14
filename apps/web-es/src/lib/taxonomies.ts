import { regions as mexicoStates } from "@/lib/mexico-map";

/**
 * Áreas de salud del producto (México): clínicas + ecosistema.
 * Orden: volumen clínico habitual primero; luego áreas adyacentes.
 *
 * - "Técnico sanitario" agrupa TUM/paramédicos, radiología e imagen, laboratorio (QFB),
 *   inhaloterapia, citotecnología y afines.
 * - "Gestión y apoyo" incluye camilleros y asistentes médicos.
 *
 * ATENCIÓN: estos labels deben coincidir con los que devuelve
 * `guess_profession` en scrapers-mx/common/normalize.py.
 */
export const professions = [
  "Enfermería",
  "Medicina",
  "Fisioterapia",
  "Técnico sanitario",
  "Farmacia",
  "Psicología",
  "Nutrición",
  "Odontología",
  "Trabajo social",
  "Formación",
  "Gestión y apoyo",
  "Administrativo",
] as const;

/** "Concertado" = asociaciones civiles e instituciones de asistencia privada (Cruz Roja Mexicana, Teletón…). */
export const sectors = ["Público", "Privado", "Concertado"] as const;

/**
 * Estados + ciudades autónomas. El campo interno se sigue
 * llamando `district` (contrato con los scrapers: `location_district`).
 * Ver docs/es/plan-lanzamiento-es.md para la recomendación estado vs provincia.
 */
export const districts = [...mexicoStates] as const;
