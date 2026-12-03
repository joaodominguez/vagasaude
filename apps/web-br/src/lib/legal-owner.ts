/**
 * Responsável pelo site (o mesmo titular do vacantessalud.es; decisão do dono, 2026-11-11).
 * Página: /contato.
 */
export const LEGAL_OWNER = {
  name: "Truecode, Lda.",
  taxId: "513626409 (NIF de Portugal)",
  address: "Rua São Romão, n.º 43, 2790-436 Queijas, Portugal",
  email: "contato@vagasaude.com.br",
  privacyEmail: "privacidade@vagasaude.com.br",
} as const;

/** Nenhuma página mostra data de atualização dos textos legais (reserva do getLegal; o CMS pode trazê-la). */
export const LEGAL_LAST_UPDATED = "";

/** Conservação dos registros de acesso (Marco Civil da Internet, Lei 12.965/2014, art. 15: 6 meses). */
export const LOG_RETENTION = "6 meses";

/** Prazo de conservação das inscrições de alerta não confirmadas (hoje só aparece em texto na política de privacidade). */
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
