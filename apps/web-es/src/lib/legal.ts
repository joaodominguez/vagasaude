/**
 * Datos legales del titular del sitio. ÚNICA fuente de verdad: las páginas
 * /aviso-legal, /privacidad y /cookies leen de aquí.
 *
 * ⚠️ ANTES DEL LANZAMIENTO hay que sustituir TODOS los valores entre corchetes
 * "[...]" por los datos reales (la LFPDPPP exige identificar al responsable en el
 * aviso de privacidad). `LEGAL_PLACEHOLDERS_PENDING` es true mientras quede
 * algún marcador, y las páginas muestran un aviso interno en ese caso (solo en
 * desarrollo, no en producción).
 */
export const LEGAL_OWNER = {
  /** Nombre y apellidos (autónomo) o razón social (sociedad). */
  name: "Truecode, Lda.",
  /** Identificación fiscal del titular (NIF de Portugal). */
  taxId: "513626409 (NIF de Portugal)",
  /** Domicilio postal completo. */
  address: "Rua São Romão, n.º 43, 2790-436 Queijas, Portugal",
  /** Email de contacto general y para ejercer derechos de protección de datos. */
  email: "contacto@empleosalud.com.mx",
  /** Datos registrales; dejar "" si no aplica. */
  registry: "",
  /** Teléfono (opcional). */
  phone: "",
} as const;

/** Fecha de última actualización de los textos legales. Actualizar al editarlos. */
export const LEGAL_LAST_UPDATED = "14 de diciembre de 2026";

/** Plazo de conservación de los registros (logs) del servidor, con IP. */
export const LOG_RETENTION = "14 días";

/** Las suscripciones a alertas sin confirmar (doble confirmación) se borran pasado este plazo. */
export const UNCONFIRMED_RETENTION = "30 días";

/**
 * Los textos legales de México (aviso de privacidad LFPDPPP, aviso legal, cookies) los redactó el equipo
 * técnico y NO han sido revisados por un jurista. Mientras sea true, las páginas muestran el aviso
 * «Texto pendiente de revisión por un jurista». Pasar a false solo tras la revisión.
 */
export const LEGAL_REVIEW_PENDING = true;
export const LEGAL_REVIEW_NOTICE = "Texto pendiente de revisión por un jurista";

export const LEGAL_PLACEHOLDERS_PENDING = [
  LEGAL_OWNER.name,
  LEGAL_OWNER.taxId,
  LEGAL_OWNER.address,
].some((value) => value.startsWith("["));

/** Marca madre (E-E-A-T): el portal es de Quase, marca de Truecode, Lda. Usado en el JSON-LD Organization. */
export const PARENT_BRAND = {
  name: "Quase",
  url: "https://quase.pt",
  legalName: LEGAL_OWNER.name,
  taxId: "513626409",
  address: {
    streetAddress: "Rua São Romão, n.º 43",
    postalCode: "2790-436",
    addressLocality: "Queijas",
    addressCountry: "PT",
  },
} as const;

/** Los 8 portales Quase (reserva del código para /quienes-somos; el CMS tiene la misma lista en /api/site-config/portals). */
export const QUASE_PORTALS = [
  { vertical: "saude", market: "it", name: "Offerte Sanità", url: "https://offertesanita.it" },
  { vertical: "educacao", market: "it", name: "OfferteScuola", url: "https://offertescuola.it" },
  { vertical: "saude", market: "pt", name: "VagaSaúde", url: "https://vagasaude.pt" },
  { vertical: "educacao", market: "pt", name: "VagaEducação", url: "https://vagaeducacao.pt" },
  { vertical: "saude", market: "br", name: "VagaSaúde", url: "https://vagasaude.com.br" },
  { vertical: "educacao", market: "br", name: "VagaEducação", url: "https://vagaeducacao.com.br" },
  { vertical: "saude", market: "es", name: "VacantesSalud", url: "https://vacantessalud.es" },
  { vertical: "educacao", market: "es", name: "VacantesEducación", url: "https://vacanteseducacion.es" },
  { vertical: "saude", market: "mx", name: "Empleo Salud", url: "https://empleosalud.com.mx" },
  { vertical: "educacao", market: "mx", name: "Empleo Educación", url: "https://empleoeducacion.com.mx" },
] as const;
