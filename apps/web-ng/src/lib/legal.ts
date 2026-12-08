/**
 * Legal details of the site owner. SINGLE source of truth: /terms, /privacy, /cookies and /contact read from here.
 *
 * The owner is the same as in the other markets (Truecode, Lda.).
 * TODO before launch: confirm with the owner and a legal adviser what must be shown for the Nigerian market
 * (Nigeria Data Protection Act 2023). Any value in square brackets "[...]" triggers `LEGAL_PLACEHOLDERS_PENDING`,
 * which shows an internal warning (development only, never in production).
 */
export const LEGAL_OWNER = {
  /** Company name. */
  name: "Truecode, Lda.",
  /** Tax ID (NIF). */
  taxId: "513626409 (Portuguese NIF)",
  /** Registered office. */
  address: "Rua São Romão, n.º 43, 2790-436 Queijas, Portugal",
  /** General contact email and email for data protection requests. The mailbox does not exist yet (pending). */
  email: "contact@medjobs.ng",
  /** Company registry details (only if applicable); leave "" if not applicable. */
  registry: "",
  /** Phone (optional). */
  phone: "",
} as const;

/** Date the legal texts were last updated. Update when they change. */
export const LEGAL_LAST_UPDATED = "8 December 2026";

/** Retention period of server logs (with IP). */
export const LOG_RETENTION = "14 days";

/** Unconfirmed alert signups (double opt-in) are deleted after this period. */
export const UNCONFIRMED_RETENTION = "30 days";

export const LEGAL_PLACEHOLDERS_PENDING = [
  LEGAL_OWNER.name,
  LEGAL_OWNER.taxId,
  LEGAL_OWNER.address,
].some((value) => value.startsWith("["));

/**
 * Parent brand: MedJobs Nigeria is one of the Quase portals (quase.pt), a brand of Truecode, Lda.
 * Used by /about, the footer and the Organization JSON-LD (parentOrganization). Details supplied by the owner (01/12/2026).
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

/** The Nigerian portals (for /about). Other markets are deliberately not listed here. */
export const QUASE_PORTALS = [
  { area: "Health", country: "Nigeria", name: "MedJobs Nigeria", url: "https://medjobs.ng" },
  { area: "Education", country: "Nigeria", name: "SchoolJobs Nigeria", url: "https://schooljobs.ng" },
] as const;
