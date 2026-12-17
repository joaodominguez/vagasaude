/**
 * Health-sector strikes in Nigeria: curated list for /strikes.
 *
 * Rules (do not relax):
 * - Only facts read in a dated union statement or a dated press report are listed; each item keeps its sources.
 * - `lastConfirmed` is the date of the newest report that confirms the status. If nothing newer is found,
 *   the page says so instead of guessing that a strike is still on or over.
 * - Reviewed weekly (Tuesdays) and on the dates in `nextCheck`.
 */

export type StrikeStatus = "ongoing" | "warning-strike" | "ultimatum" | "averted" | "suspended" | "ended";

export type StrikeSource = { label: string; url: string; published: string };

export type Strike = {
  id: string;
  union: string;
  unionFull: string;
  status: StrikeStatus;
  /** Who is affected, in plain words. */
  scope: string;
  /** ISO date the action started (or the ultimatum was issued). */
  start: string;
  /** ISO date it ended, was suspended or the ultimatum expires. */
  end?: string;
  /** Date of the newest report that confirms the status. */
  lastConfirmed: string;
  /** ISO date we will check again (deadline, end of a warning strike). */
  nextCheck?: string;
  summary: string;
  demands: string;
  sources: StrikeSource[];
  /** Our own guide on the subject, if any. */
  guide?: { href: string; label: string };
};

export type PastStrike = {
  id: string;
  period: string;
  union: string;
  what: string;
  sources: StrikeSource[];
};

export const STRIKES_PUBLISHED_AT = "2026-12-16";
export const STRIKES_CHECKED_AT = "2026-12-17";

export const STATUS_LABEL: Record<StrikeStatus, string> = {
  ongoing: "On strike",
  "warning-strike": "Warning strike",
  ultimatum: "Ultimatum",
  averted: "Averted for now",
  suspended: "Suspended",
  ended: "Ended",
};

/** Order on the page: what affects classes now comes first. */
const STATUS_ORDER: Record<StrikeStatus, number> = {
  ongoing: 0,
  "warning-strike": 1,
  ultimatum: 2,
  averted: 3,
  suspended: 4,
  ended: 5,
};

export const CURRENT_STRIKES: Strike[] = [
  {
    id: "borno-doctors",
    union: "Borno doctors",
    unionFull: "Borno State Doctors Association",
    status: "averted",
    scope: "Members of the Borno State Doctors Association.",
    start: "2026-12-13",
    end: "2026-12-13",
    lastConfirmed: "2026-12-16",
    summary:
      "The association had declared a three-day warning strike from 15 to 18 December 2026. After a meeting at the Ministry of Health in Maiduguri on Sunday 13 December, it suspended the ultimatum and agreed to keep talking with the state government.",
    demands:
      "Payment of the Professional Allowance Table (PAT), action on the shortage of doctors and House Officers' pay in line with federal teaching hospitals. The meeting agreed to prioritise the outstanding allowances.",
    sources: [
      {
        label: "The Guardian: Borno doctors declare warning strike over allowances, others",
        url: "https://guardian.ng/features/health/borno-doctors-declare-warning-strike-over-allowances-others",
        published: "2026-12-13",
      },
      {
        label: "National Accord: Borno doctors suspend strike notice, applaud Zulum's health reforms",
        url: "https://nationalaccordnewspaper.com/borno-doctors-suspend-strike-notice-applaud-zulums-health-reforms/",
        published: "2026-12-13",
      },
      {
        label: "Daily Struggle: Borno doctors suspend strike notice, applaud Zulum's health reforms",
        url: "https://www.dailystruggle.ng/2026/12/borno-doctors-suspend-strike-notice.html",
        published: "2026-12-16",
      },
    ],
  },
  {
    id: "nard-deadline",
    union: "NARD",
    unionFull: "Nigerian Association of Resident Doctors",
    status: "ultimatum",
    scope: "Resident doctors in federal and state teaching and specialist hospitals nationwide.",
    start: "2026-11-19",
    end: "2026-12-20",
    lastConfirmed: "2026-11-20",
    nextCheck: "2026-12-21",
    summary:
      "After its extraordinary National Executive Council on 19 November 2026, NARD chose to continue dialogue rather than strike, but said it will review the government's response by 20 December and decide on further steps if its demands remain unpaid. No strike has been declared.",
    demands:
      "The remaining 14 of 18 months of Professional Allowance Table (PAT) arrears in a single payment before Christmas, Batch 10 promotion arrears, and approval of the Collective Bargaining Agreement with a budget and timeline.",
    sources: [
      {
        label: "Premium Times: Resident doctors demand outstanding allowances before Christmas",
        url: "https://www.premiumtimesng.com/news/top-news/926567-resident-doctors-demand-outstanding-allowances-before-christmas.html",
        published: "2026-11-19",
      },
      {
        label: "ThisDay: Doctors give FG December 20 deadline to resolve dispute on welfare",
        url: "https://www.thisdaylive.com/2026/11/20/doctors-give-fg-december-20-deadline-to-resolve-dispute-on-welfare/",
        published: "2026-11-20",
      },
    ],
  },
  {
    id: "namda-warning",
    union: "NAMDA",
    unionFull: "Nigerian Association of Medical and Dental Academics",
    status: "warning-strike",
    scope:
      "Medical and dental lecturers in university colleges of medicine (teaching and the training of doctors and dental surgeons).",
    start: "2026-12-07",
    end: "2026-12-13",
    lastConfirmed: "2026-12-08",
    nextCheck: "2026-12-17",
    summary:
      "NAMDA's emergency National Executive Council, meeting in Abuja on 28 November 2026, called a one-week warning strike from 7 December. Reports dated 8 December say members withdrew their services and activities in medical colleges were grounded. The council was due to meet after the week to decide its next step; we have not yet found a report of that decision.",
    demands:
      "Implementation of the agreements of 11 September 2025 and 2026 on academic allowances and salary arrears, and an end to what NAMDA calls discriminatory pay and pension rules.",
    sources: [
      {
        label: "ICIR: NAMDA threatens nationwide strike over failed salary agreements",
        url: "https://www.icirnigeria.org/namda-threatens-nationwide-strike-over-failed-salary-agreements/",
        published: "2026-11-30",
      },
      {
        label: "Leadership via allAfrica: Medical lecturers begin 7-day warning strike across Nigerian universities",
        url: "https://allafrica.com/stories/202612090108.html",
        published: "2026-12-08",
      },
    ],
    guide: {
      href: "/news/namda-warning-strike-medical-academics-conmess",
      label: "Our guide to the NAMDA warning strike",
    },
  },
  {
    id: "asucon-kano",
    union: "ASUCON (Kano)",
    unionFull: "Academic Staff Union of Colleges of Nursing, Kano State",
    status: "ultimatum",
    scope: "Lecturers in Kano State colleges of nursing.",
    start: "2026-12-10",
    end: "2026-12-17",
    lastConfirmed: "2026-12-11",
    nextCheck: "2026-12-17",
    summary:
      "The lecturers gave the Kano State Government seven days, from 10 December 2026, to act on a probe report, and said they could begin an indefinite strike if nothing is done.",
    demands: "Action by the state government on the report of a probe affecting the colleges.",
    sources: [
      {
        label: "Daily Times: Kano nursing college lecturers give government seven days to act on probe report",
        url: "https://dailytimesng.com/kano-nursing-college-lecturers-give-government-seven-days-to-act-on-probe-report/",
        published: "2026-12-11",
      },
    ],
  },
];

export const PAST_STRIKES_2026: PastStrike[] = [
  {
    id: "nard-truce-aug",
    period: "27 Jun to 4 Aug 2026",
    union: "NARD",
    what:
      "On 27 June NARD declared a trade dispute and extended its ultimatum by four weeks. On 4 August, after a meeting with the President's Chief of Staff, Femi Gbajabiamila, it said it would suspend the planned strike, citing agreed timelines on salaries, promotions and allowances.",
    sources: [
      {
        label: "allAfrica: Resident doctors threaten nationwide strike, give Federal Govt 4-week ultimatum",
        url: "https://allafrica.com/stories/202606290134.html",
        published: "2026-06-29",
      },
      {
        label: "allAfrica: Resident doctors, govt enter into truce to suspend planned strike",
        url: "https://allafrica.com/stories/202608050131.html",
        published: "2026-08-05",
      },
    ],
  },
  {
    id: "nard-april",
    period: "April 2026",
    union: "NARD",
    what:
      "NARD announced an indefinite nationwide strike after the federal government reversed the reviewed Professional Allowance Table from April 2026. Its emergency NEC on Saturday 25 April suspended the strike after new government commitments on allowances, arrears and training funds.",
    sources: [
      {
        label: "allAfrica: Nigerian resident doctors commence indefinite strike",
        url: "https://allafrica.com/stories/202604080111.html",
        published: "2026-04-08",
      },
      {
        label: "allAfrica: Resident doctors suspend planned nationwide strike",
        url: "https://allafrica.com/stories/202604270097.html",
        published: "2026-04-27",
      },
    ],
  },
  {
    id: "johesu-84-days",
    period: "15 Nov 2025 to 6 Feb 2026",
    union: "JOHESU",
    what:
      "Health workers other than doctors (nurses, pharmacists, laboratory scientists and others) held an 84-day indefinite strike over the CONHESS salary adjustment. It was suspended on 6 February 2026 after agreements that included budgeting for the adjustment in 2026 and withdrawing the no-work-no-pay directive.",
    sources: [
      {
        label: "Premium Times via allAfrica: Patients stranded across Nigeria as health workers' strike enters third month",
        url: "https://allafrica.com/stories/202601160390.html",
        published: "2026-01-16",
      },
      {
        label: "Peoples Gazette: JOHESU suspends 84-day nationwide strike",
        url: "https://gazettengr.com/johesu-suspends-84-day-nationwide-strike/",
        published: "2026-02-06",
      },
    ],
  },
  {
    id: "nard-january",
    period: "January 2026",
    union: "NARD",
    what:
      "NARD planned to resume its nationwide strike (TICS 2.0) on 12 January. On 11 January it suspended the plan after commitments from the federal government, days after the National Industrial Court issued an interim order restraining the strike.",
    sources: [
      {
        label: "allAfrica: Resident doctors to resume strike January 12",
        url: "https://allafrica.com/stories/202601030123.html",
        published: "2026-01-03",
      },
      {
        label: "allAfrica: Nigeria's resident doctors suspend planned strike, give reasons",
        url: "https://allafrica.com/stories/202601120010.html",
        published: "2026-01-12",
      },
    ],
  },
];

/** Context that is not a strike but changes the picture (shown under the list). */
export const STRIKE_CONTEXT = {
  text: "On 8 December 2026 the federal government agreed with the NMA, JOHESU and NANNM a 30% rise in basic salaries and related allowances under CONMESS and CONHESS, from 1 January 2027. It does not settle the NARD arrears or the NAMDA allowances listed above.",
  source: {
    label: "Premium Times: Federal govt links 30% salary increase for health workers to migration concerns",
    url: "https://www.premiumtimesng.com/news/top-news/931398-federal-govt-links-30-salary-increase-for-health-workers-to-migration-concerns.html",
    published: "2026-12-10",
  },
  guide: { href: "/news/health-workers-30-percent-pay-rise-january-2027", label: "What the 30% rise means for federal jobs" },
};

export function sortStrikes(list: Strike[]): Strike[] {
  return [...list].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.lastConfirmed.localeCompare(a.lastConfirmed),
  );
}

/**
 * Is the action keeping people off work on the check date? Indefinite strikes count until a report says
 * otherwise; a warning strike only during its announced days.
 */
export function isRunning(strike: Strike, checkedAt: string = STRIKES_CHECKED_AT): boolean {
  if (strike.status === "ongoing") return true;
  if (strike.status === "warning-strike") return !strike.end || strike.end >= checkedAt;
  return false;
}

/** Days between the last confirming report and the check date (to flag older items). */
export function daysSinceConfirmed(strike: Strike, checkedAt: string = STRIKES_CHECKED_AT): number {
  const ms = Date.parse(`${checkedAt}T00:00:00Z`) - Date.parse(`${strike.lastConfirmed}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatStrikeDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function monthYear(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** All distinct sources, for JSON-LD citation. */
export function allStrikeSources(): StrikeSource[] {
  const seen = new Map<string, StrikeSource>();
  for (const item of [...CURRENT_STRIKES, ...PAST_STRIKES_2026]) {
    for (const source of item.sources) if (!seen.has(source.url)) seen.set(source.url, source);
  }
  if (!seen.has(STRIKE_CONTEXT.source.url)) seen.set(STRIKE_CONTEXT.source.url, STRIKE_CONTEXT.source);
  return [...seen.values()];
}
