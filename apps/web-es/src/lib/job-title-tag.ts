import { displayTitle, fromAllCaps } from "./display-title";
import { isSneJob, sneRoleTitle } from "./sne";

/**
 * <title> de las páginas de oferta (D20, 08/12; igual que el BR del 04/12). Antes: título de la fuente + « — empresa»
 * (+ « | VacantesSalud»): mediana 84 caracteres, 37 de 40 por encima de 60, títulos EN MAYÚSCULAS («GEROCULTOR/A -
 * AUXILIAR … (BALLESOL OLEIROS)») y «Oferta vía Col·legi de Metges…» como empresa. Ahora: «Puesto en Ciudad — Empresa»,
 * ≤ 60 caracteres. Preferencia: con empresa y marca → con empresa → sin empresa con marca → sin empresa → solo el primer
 * tramo del puesto («Gerocultor/a - Auxiliar …» → «Gerocultor/a») → corte limpio. No cambia slug, canonical, H1 ni
 * JSON-LD. Funciones puras.
 */

const BRAND = " | VacantesSalud";
const MAX = 60;

/** Intermediarios, no empleadores: no aportan nada en el <title>. */
const NOT_EMPLOYER_RE = /^(?:oferta v[ií]a|empresa anunciante|empresa confidencial|entidad no divulgada)/i;

/** «Servicio Gallego de Salud (Sergas)» → «Sergas»; «Grupo X (Unidad Y)» → «Grupo X»; «Red X — Centro Y» → «Red X». */
export function shortCompany(company: string | null | undefined): string {
  const raw = (company || "").trim();
  if (!raw || NOT_EMPLOYER_RE.test(raw)) return "";
  const acronym = raw.match(/\(([\p{L}\d&.\- ]{2,12})\)\s*$/u);
  if (acronym && /\p{Lu}/u.test(acronym[1]) && !/\s/.test(acronym[1].trim())) return acronym[1].trim();
  return raw
    .replace(/\s*\([^)]*\)\s*$/, "")
    .split(/\s+[—–-]\s+/)[0]
    .replace(/[\s.,;:]+$/, "")
    .trim();
}

function mostlyCaps(text: string): boolean {
  const letters = text.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length;
  return letters.length >= 6 && upper / letters.length >= 0.75;
}

function fold(text: string): string {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Referencias internas de la fuente: «ref.:(7938)», «Ref. 12345», «(REF-889)». */
const REF_RE = /\s*\(?\bref(?:erencia)?\.?\s*[:.#]?\s*\(?[\w-]*\d[\w-]*\)?\)?/gi;

export function cleanRole(role: string, place: { company?: string; city?: string } = {}): string {
  let out = role
    .replace(REF_RE, "")
    .replace(/_/g, " ")
    .replace(/[·•]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // «Puesto | Servicio | Centro» (Pandapé, Gupy…) → «Puesto (Servicio)».
  const parts = out.split(/\s+\|\s+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) out = parts[1].length <= 30 ? `${parts[0]} (${parts[1]})` : parts[0];
  // Paréntesis final que repite la empresa o la ciudad: «… (BALLESOL OLEIROS)», «… (La Coruña)».
  const tail = out.match(/\s*\(([^()]+)\)\s*$/);
  if (tail) {
    const inside = fold(tail[1]);
    const company = fold(place.company || "").split(/\s+/)[0] || "";
    const city = fold(place.city || "");
    const repeats = (company.length >= 4 && inside.includes(company)) || (city && (inside.includes(city) || city.includes(inside)));
    if (repeats && out.length - tail[0].length >= 4) out = out.slice(0, out.length - tail[0].length).trim();
  }
  out = mostlyCaps(out)
    ? fromAllCaps(out).replace(CA_SMALL_RE, (word) => word.toLowerCase())
    : out
        .split(/(\s+[-–—]\s+)/)
        .map((segment) => (mostlyCaps(segment) ? fromAllCaps(segment).replace(CA_SMALL_RE, (word) => word.toLowerCase()) : segment))
        .join("");
  out = out.replace(/[\s,;:·\-–—/]+$/, "").trim();
  return out.charAt(0).toLocaleUpperCase("es-ES") + out.slice(1);
}

/** Conectores (es/ca) que no pueden cerrar un título cortado. */
const TRAILING_CONNECTOR_RE =
  /\s+(?:de|del|la|el|los|las|en|para|con|por|al|a|y|e|o|u|per|amb|i|les|els|dels|d'una|d'un)$/i;

/** Palabras catalanas de 3 letras que fromAllCaps toma por siglas («AMB», «PER»). */
const CA_SMALL_RE = /\b(?:AMB|PER|LES|ELS|DEL|DELS|ALS|IVA|ESSA|ERA)\b/g;

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max - 1);
  const space = slice.lastIndexOf(" ");
  let base = space > max * 0.6 ? slice.slice(0, space) : slice;
  let prev: string;
  do {
    prev = base;
    base = base.replace(/[\s,;:–—\-/(]+$/, "").replace(TRAILING_CONNECTOR_RE, "");
  } while (base !== prev);
  return `${base}…`;
}

/** Nombres de ciudad que algunas fuentes dan en inglés o en otra forma. */
const CITY_ALIASES: Record<string, string> = {
  seville: "sevilla",
  saragossa: "zaragoza",
  "la coruna": "a coruna",
  corunna: "a coruna",
  majorca: "mallorca",
};

export type JobTitleTag = { title: string; absolute: boolean };

export function jobTitleTag(job: {
  title: string;
  company?: string | null;
  city?: string | null;
  district?: string | null;
  source?: string | null;
}): JobTitleTag {
  const company = shortCompany(job.company);
  // «Coruña, A», «Rozas de Madrid, Las» (formato del INE) → «A Coruña», «Las Rozas de Madrid».
  const city = (job.city || "").trim().replace(/^(.+?),\s*(A|O|As|Os|La|El|Los|Las|L'|Es|Sa|Ses|Els)$/u, (_, name, art) =>
    art.endsWith("'") ? `${art}${name}` : `${art} ${name}`,
  );
  const base = isSneJob(job)
    ? sneRoleTitle(job.title)
    : displayTitle(job.title, { company: job.company, city: job.city, district: job.district });
  let role = cleanRole(base, { company: job.company ?? undefined, city });
  // El H1 ya viene de MAYÚSCULAS convertidas por displayTitle: corregir las palabras catalanas cortas.
  if (mostlyCaps(job.title)) role = role.replace(CA_SMALL_RE, (word) => word.toLowerCase());
  // La ciudad ya está en el puesto (también con su nombre en inglés: «Seville»), o solo tenemos la comunidad
  // (city = district) y el puesto ya lleva un lugar («… - A Coruña (La Coruña)»): no repetir.
  const names = [fold(city), CITY_ALIASES[fold(city)] ?? ""].filter(Boolean);
  const regionOnly = Boolean(city) && fold(city) === fold(job.district || "");
  const mentions = (r: string) => names.some((name) => fold(r).includes(name)) || (regionOnly && /\s[-–—]\s|\(/.test(r));
  const hasCity = Boolean(city) && !mentions(role);
  const withCity = (r: string) => (hasCity && !mentions(r) ? `${r} en ${city}` : r);
  const withCompany = (text: string, r: string) =>
    company && !fold(r).includes(fold(company)) ? `${text} — ${company}` : text;

  const roleCity = withCity(role);
  const full = withCompany(roleCity, role);
  if ((full + BRAND).length <= MAX) return { title: full, absolute: false };
  if (full.length <= MAX) return { title: full, absolute: true };
  if ((roleCity + BRAND).length <= MAX) return { title: roleCity, absolute: false };
  if (roleCity.length <= MAX) return { title: roleCity, absolute: true };
  // Sin ciudad antes que cortar: «Terapeuta Ocupacional para centros de día en Fuerteventura» cabe entero.
  if (role.length <= MAX) return { title: role, absolute: (role + BRAND).length > MAX };

  // «Gerocultor/a - Auxiliar de Enfermería Centro Residencial…»: el primer tramo ya es el puesto.
  const head = role.split(/\s+[-–—]\s+/)[0].trim();
  if (head.length >= 6 && head !== role) {
    const headCity = withCity(head);
    const headFull = withCompany(headCity, head);
    if (headFull.length <= MAX) return { title: headFull, absolute: (headFull + BRAND).length > MAX };
    if (headCity.length <= MAX) return { title: headCity, absolute: (headCity + BRAND).length > MAX };
    if (head.length <= MAX) return { title: head, absolute: (head + BRAND).length > MAX };
  }
  return { title: cutAtWord(roleCity, MAX), absolute: true };
}
