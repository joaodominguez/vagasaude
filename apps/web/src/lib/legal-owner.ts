/**
 * Responsável pelo site (o mesmo titular do vacantessalud.es; decisão do dono, 2026-11-11).
 * Página: /contacto.
 */
export const LEGAL_OWNER = {
  name: "Truecode, Lda.",
  taxId: "513626409 (NIF de Portugal)",
  address: "Rua São Romão, n.º 43, 2790-436 Queijas, Portugal",
  email: "contacto@vagasaude.pt",
  privacyEmail: "privacidade@vagasaude.pt",
} as const;

/** Marca que opera o site (hoje só aparece em texto na política de privacidade). */
export const LEGAL_BRAND = "Quase (quase.pt)";

/** Data da última atualização dos textos legais: este site não a mostra (vazio). */
export const LEGAL_LAST_UPDATED = "";

/** Conservação dos registos de acesso (texto da política de privacidade). */
export const LOG_RETENTION = "14 dias";

/** Prazo de conservação das inscrições de alerta não confirmadas (texto da política de privacidade). */
export const UNCONFIRMED_RETENTION = "30 dias";

/** Marca-mãe (E-E-A-T): o portal é da Quase, marca da Truecode, Lda. Usado no JSON-LD Organization. */
export const PARENT_BRAND = {
  name: "Quase",
  url: "https://quase.pt",
  legalName: "Truecode, Lda.",
  taxId: "513626409",
  address: {
    streetAddress: "Rua São Romão, n.º 43",
    postalCode: "2790-436",
    addressLocality: "Queijas",
    addressCountry: "PT",
  },
} as const;

/** Os 8 portais Quase (reserva do código para /sobre-nos; o CMS tem a mesma lista em /api/site-config/portals). */
export const QUASE_PORTALS = [
  { vertical: "saude", market: "it", name: "Offerte Sanità", url: "https://offertesanita.it" },
  { vertical: "educacao", market: "it", name: "OfferteScuola", url: "https://offertescuola.it" },
  { vertical: "saude", market: "pt", name: "VagaSaúde", url: "https://vagasaude.pt" },
  { vertical: "educacao", market: "pt", name: "VagaEducação", url: "https://vagaeducacao.pt" },
  { vertical: "saude", market: "br", name: "VagaSaúde", url: "https://vagasaude.com.br" },
  { vertical: "educacao", market: "br", name: "VagaEducação", url: "https://vagaeducacao.com.br" },
  { vertical: "saude", market: "es", name: "VacantesSalud", url: "https://vacantessalud.es" },
  { vertical: "educacao", market: "es", name: "VacantesEducación", url: "https://vacanteseducacion.es" },
] as const;
