/**
 * Dati legali del titolare del sito. UNICA fonte di verita': le pagine
 * /note-legali, /privacy, /cookie e /contatti leggono da qui.
 *
 * Il titolare e' lo stesso della versione spagnola (Truecode, Lda.).
 * TODO prima del lancio: verificare con il titolare i dati da mostrare per
 * il mercato italiano (D.Lgs. 70/2003 art. 7, GDPR art. 13). Ogni valore tra
 * parentesi quadre "[...]" fa scattare `LEGAL_PLACEHOLDERS_PENDING`, che mostra
 * un avviso interno (solo in sviluppo, non in produzione).
 */
export const LEGAL_OWNER = {
  /** Ragione sociale. */
  name: "Truecode, Lda.",
  /** Partita IVA / NIF. */
  taxId: "513626409 (NIF portoghese)",
  /** Sede legale completa. */
  address: "Rua São Romão, n.º 43, 2790-436 Queijas, Portogallo",
  /** Email di contatto generale e per esercitare i diritti sulla protezione dei dati. */
  email: "contatti@offertesanita.it",
  /** Dati di registro imprese (solo se applicabile); lasciare "" se non applicabile. */
  registry: "",
  /** Telefono (facoltativo). */
  phone: "",
} as const;

/** Data di ultimo aggiornamento dei testi legali. Aggiornare quando si modificano. */
export const LEGAL_LAST_UPDATED = "2 dicembre 2026";

/** Periodo di conservazione dei log del server (con IP). */
export const LOG_RETENTION = "14 giorni";

/** Le iscrizioni agli avvisi non confermate (doppia conferma) vengono cancellate dopo questo periodo. */
export const UNCONFIRMED_RETENTION = "30 giorni";

export const LEGAL_PLACEHOLDERS_PENDING = [
  LEGAL_OWNER.name,
  LEGAL_OWNER.taxId,
  LEGAL_OWNER.address,
].some((value) => value.startsWith("["));

/**
 * Marchio madre: Offerte Sanità è uno degli otto portali di Quase (quase.pt), marchio di Truecode, Lda.
 * Usato da /chi-siamo, dal footer e dal JSON-LD Organization (parentOrganization). Dati forniti dal titolare (01/12/2026).
 */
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

/** Gli otto portali Quase (per /chi-siamo). */
export const QUASE_PORTALS = [
  { area: "Sanità", country: "Italia", name: "Offerte Sanità", url: "https://offertesanita.it" },
  { area: "Scuola", country: "Italia", name: "OfferteScuola", url: "https://offertescuola.it" },
  { area: "Sanità", country: "Portogallo", name: "VagaSaúde", url: "https://vagasaude.pt" },
  { area: "Scuola", country: "Portogallo", name: "VagaEducação", url: "https://vagaeducacao.pt" },
  { area: "Sanità", country: "Brasile", name: "VagaSaúde", url: "https://vagasaude.com.br" },
  { area: "Scuola", country: "Brasile", name: "VagaEducação", url: "https://vagaeducacao.com.br" },
  { area: "Sanità", country: "Spagna", name: "VacantesSalud", url: "https://vacantessalud.es" },
  { area: "Scuola", country: "Spagna", name: "VacantesEducación", url: "https://vacanteseducacion.es" },
] as const;
