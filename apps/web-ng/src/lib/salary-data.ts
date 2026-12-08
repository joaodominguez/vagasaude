/**
 * Salary data for /salaries. Every figure carries its source and date. Nothing here is estimated or invented.
 *
 * Origin: docs-estrategia/nigeria-saude-hospitais-salarios-2026-12-08.md (sections 3.1 to 3.3) and
 * nigeria-emprego-publico-2026-12-08.md (section 3.4), checked on 08/12/2026.
 *
 * Rules applied:
 *  - CONMESS / CONHESS tables come from the official NSIWC circulars SWC.04/T/207 and SWC.04/T/210 (23/09/2024, effective 29/07/2024).
 *    The circulars are scanned images; the figures were read by eye and checked for internal consistency. Rows marked
 *    "cross-checked" also match an independent secondary source; the rest are "scan only" and a second visual check is pending.
 *  - Monthly figures are annual / 12 rounded (our arithmetic) and are labelled as such.
 *  - Allowances (call duty, hazard, uniform...) are NOT shown: no figure for them survived conflict checks.
 *  - Figures from Legit.ng or blogs are never used (they conflict with the official table).
 */

export type SalarySource = {
  label: string;
  url: string;
  /** ISO date of the document or article. */
  date: string;
  kind: "official-scan" | "official-advert" | "press";
  note?: string;
};

export const SALARY_CHECKED_AT = "2026-12-08";
export const SALARY_EFFECTIVE_FROM = "2024-07-29";

export const SRC_CONMESS: SalarySource = {
  label: "NSIWC circular SWC.04/T/207: Implementation of the new national minimum wage in the Federal Public Service, CONMESS",
  url: "https://nsiwc.gov.ng/download/implementation-of-the-new-national-minimum-wage-in-the-federal-public-service-the-consolidated-medical-salary-structure-conmess/?wpdmdl=40919",
  date: "2024-09-23",
  kind: "official-scan",
  note: "Scanned PDF (image). Effective 29 July 2024.",
};

export const SRC_CONHESS: SalarySource = {
  label: "NSIWC circular SWC.04/T/210: Implementation of the new minimum wage in the Federal Public Service, CONHESS",
  url: "https://nsiwc.gov.ng/download/1-implementation-of-the-new-minimum-wage-in-the-federal-public-service-the-consolidated-health-salary-structure-conhess/?wpdmdl=40908",
  date: "2024-09-23",
  kind: "official-scan",
  note: "Scanned PDF (image). Effective 29 July 2024. The scan was cut off on the right, so only steps up to 13 were read.",
};

export const SRC_NSIWC_LIST: SalarySource = {
  label: "NSIWC: circulars and salary structures (official listing)",
  url: "https://nsiwc.gov.ng/information-center/circulars-salary-structures/",
  date: "2024-09-23",
  kind: "official-scan",
  note: "Lists the circulars, including the 2024 national minimum wage circulars.",
};

export const SRC_PROFOLIO: SalarySource = {
  label: "Profolio: house officer salary guide (cites circular T/207)",
  url: "https://www.profolio.ng/house-officer/salary-guide",
  date: "2026-01-01",
  kind: "press",
  note: "Secondary source, undated (marked 2026). Used only to cross-check CONMESS 01 and 02.",
};

export const SRC_MINIMUM_WAGE: SalarySource = {
  label: "ThisDay: Tinubu signs N70,000 minimum wage bill into law",
  url: "https://www.thisdaylive.com/2024/07/30/tinubu-signs-n70000-minimum-wage-bill-into-law-amid-unease-over-planned-protest/",
  date: "2024-07-30",
  kind: "press",
  note: "Press report (the law is the Minimum Wage (Amendment) Act 2024, signed 29 July 2024). The text of the Act was not located.",
};

export const SRC_PREMIUM_TIMES: SalarySource = {
  label: "Premium Times: health workers extend nationwide strike, accuse FG of stalling salary adjustment",
  url: "https://www.premiumtimesng.com/health/health-news/841823-health-workers-extend-nationwide-strike-accuse-fg-of-stalling-salary-adjustment.html",
  date: "2025-12-09",
  kind: "press",
};

export const SRC_GAZETTE: SalarySource = {
  label: "Gazette: JOHESU suspends 84-day nationwide strike",
  url: "https://gazettengr.com/johesu-suspends-84-day-nationwide-strike/",
  date: "2026-02-06",
  kind: "press",
};

export const SRC_NEWSEXPRESS: SalarySource = {
  label: "NewsExpress: doctors give FG 21-day ultimatum to withdraw new circular on salary adjustment",
  url: "https://www.newsexpressngr.com/news/266958/doctors-give-fg-21-day-ultimatum-to-withdraw-new-circular-on-salary-adjustment",
  date: "2025-07-03",
  kind: "press",
};

export const SRC_FCC: SalarySource = {
  label: "Federal Character Commission: recruitment adverts (OAUTHC advert of 20 October 2026)",
  url: "https://fcc.gov.ng/recruitment/",
  date: "2026-10-20",
  kind: "official-advert",
  note: "The advert prints the figures without a unit; we assume annual.",
};

export type CheckStatus = "cross-checked" | "scan-only";

export type ConmessRow = {
  grade: string;
  /** Plain-words note, only where the report or an official source supports it. */
  note?: string;
  steps: number;
  step1: number;
  /** Last step; null where the report gives only step 1. */
  lastStep: number | null;
  check: CheckStatus;
  checkNote: string;
};

export const CONMESS_ROWS: ConmessRow[] = [
  { grade: "CONMESS 01", note: "House officer level", steps: 1, step1: 2_564_501, lastStep: null, check: "cross-checked", checkNote: "Monthly figure matches the Profolio guide." },
  { grade: "CONMESS 02", steps: 11, step1: 2_745_750, lastStep: 3_301_546, check: "cross-checked", checkNote: "Step 1 and step 11 match CONHESS 10, an independent table in the other circular." },
  { grade: "CONMESS 03", steps: 11, step1: 3_710_061, lastStep: 4_436_476, check: "scan-only", checkNote: "Read from the scan; second visual check pending." },
  { grade: "CONMESS 04", steps: 11, step1: 4_634_964, lastStep: 5_731_642, check: "scan-only", checkNote: "Read from the scan; second visual check pending." },
  { grade: "CONMESS 05", steps: 9, step1: 5_483_017, lastStep: 6_675_544, check: "scan-only", checkNote: "Read from the scan; second visual check pending." },
  { grade: "CONMESS 06", steps: 9, step1: 7_113_184, lastStep: 8_636_171, check: "scan-only", checkNote: "Read from the scan; second visual check pending." },
  { grade: "CONMESS 07", note: "Consultant level (as labelled in our reading of the table)", steps: 9, step1: 9_952_637, lastStep: 11_979_154, check: "cross-checked", checkNote: "Monthly step 1 (N829,386) matches a secondary source." },
];

export type ConhessRow = {
  grade: string;
  step1: number;
  /** A later step as read from the scan (step number and annual value). */
  laterStep: { step: number; annual: number };
  check: CheckStatus;
  checkNote: string;
};

const SCAN = "Read from the scan; second visual check pending.";

export const CONHESS_ROWS: ConhessRow[] = [
  { grade: "CONHESS 01", step1: 930_000, laterStep: { step: 9, annual: 1_003_110 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 02", step1: 934_441, laterStep: { step: 9, annual: 1_024_311 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 03", step1: 950_125, laterStep: { step: 9, annual: 1_058_075 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 04", step1: 996_146, laterStep: { step: 9, annual: 1_121_616 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 05", step1: 1_082_063, laterStep: { step: 9, annual: 1_234_953 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 06", step1: 1_439_506, laterStep: { step: 9, annual: 1_720_370 }, check: "cross-checked", checkNote: "Monthly step 1 (N119,959) matches a secondary source." },
  { grade: "CONHESS 07", step1: 1_871_883, laterStep: { step: 9, annual: 2_249_952 }, check: "cross-checked", checkNote: "Monthly step 1 (N155,990) matches a secondary source." },
  { grade: "CONHESS 08", step1: 2_094_793, laterStep: { step: 9, annual: 2_539_521 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 09", step1: 2_388_908, laterStep: { step: 9, annual: 2_871_015 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 10", step1: 2_745_750, laterStep: { step: 11, annual: 3_301_546 }, check: "cross-checked", checkNote: "Identical to CONMESS 02 at every step, an independent table in the other circular." },
  { grade: "CONHESS 11", step1: 3_171_717, laterStep: { step: 11, annual: 3_777_063 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 12", step1: 3_676_126, laterStep: { step: 11, annual: 4_519_725 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 13", step1: 4_328_474, laterStep: { step: 9, annual: 5_245_803 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 14", step1: 5_217_989, laterStep: { step: 9, annual: 6_305_837 }, check: "scan-only", checkNote: SCAN },
  { grade: "CONHESS 15", step1: 6_795_091, laterStep: { step: 9, annual: 8_146_103 }, check: "scan-only", checkNote: SCAN },
];

export const MINIMUM_WAGE = {
  monthly: 70_000,
  previous: 30_000,
  signed: "2024-07-29",
  law: "Minimum Wage (Amendment) Act 2024",
  source: SRC_MINIMUM_WAGE,
};

/** Figures printed in an official advert (not a pay scale): shown as quoted, unit assumed. */
export const ADVERT_FIGURES = [
  {
    employer: "Obafemi Awolowo University Teaching Hospitals Complex (OAUTHC), Ile-Ife",
    advertDate: "2026-10-20",
    post: "Consultant Specialist Grade I",
    grade: "CONMESS 06, step 04",
    amount: 7_684_304,
    source: SRC_FCC,
  },
  {
    employer: "Obafemi Awolowo University Teaching Hospitals Complex (OAUTHC), Ile-Ife",
    advertDate: "2026-10-20",
    post: "Medical Officer",
    grade: "CONMESS 03, step 02",
    amount: 3_782_702,
    source: SRC_FCC,
  },
] as const;

/** Where grades appear in adverts (so readers see the same title can sit on different grades). */
export const GRADE_EXAMPLES: Array<{ text: string; source: SalarySource }> = [
  { text: "OAUTHC advert, 20 October 2026: Medical Officer at CONMESS 03 (step 02); Consultant Specialist Grade I at CONMESS 06 (step 04).", source: SRC_FCC },
  { text: "NAUTH Nnewi advert, October 2026: consultants at CONMESS 5; residents and medical and dental officers at CONMESS 2.", source: SRC_FCC },
  { text: "UDUTH Sokoto advert, October 2026: a pharmacist post at CONHESS 9.", source: SRC_FCC },
];

export type StatusNote = { date: string; text: string; source: SalarySource };

export const STATUS_NOTES: StatusNote[] = [
  { date: "2025-07-03", text: "A circular on doctors' and dentists' allowances (27 June 2025) was rejected by the Nigerian Medical Association, which gave the government a 21-day ultimatum. The reports give no naira figures, so we show none.", source: SRC_NEWSEXPRESS },
  { date: "2025-12-09", text: "JOHESU (health workers' unions) was on strike from 15 November 2025 demanding an adjustment of CONHESS in line with CONMESS. No new CONHESS table or adjustment circular existed at that date.", source: SRC_PREMIUM_TIMES },
  { date: "2026-02-06", text: "The strike was suspended on 6 February 2026. The agreement provides money in the 2026 Budget for the CONHESS adjustment, with no percentage or date.", source: SRC_GAZETTE },
];

export const ALL_SOURCES: SalarySource[] = [
  SRC_CONMESS,
  SRC_CONHESS,
  SRC_NSIWC_LIST,
  SRC_MINIMUM_WAGE,
  SRC_PROFOLIO,
  SRC_FCC,
  SRC_NEWSEXPRESS,
  SRC_PREMIUM_TIMES,
  SRC_GAZETTE,
];

/** Monthly figure = annual / 12, rounded (our arithmetic, not an official figure). */
export function monthlyOf(annual: number) {
  return Math.round(annual / 12);
}
