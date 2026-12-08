/**
 * Facts for the job summary (healthcare, Nigeria). Pure, cautious functions:
 * they return a value only when the text says so explicitly.
 */
import { foldText } from "./display-title";

/** Title + description + requirements (the title is the first line). */
export function jobFullText(job: {
  title: string;
  description: string;
  requirements?: string[];
}): string {
  return [job.title, job.description, ...(job.requirements ?? [])].filter(Boolean).join("\n");
}

function lowerFirst(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

// ---------- Hours ----------

const HOURS_RES = [
  /(?<![\d,./])(\d{1,2})(?:\s*(?:to|-|and)\s*(\d{1,2}))?\s*hours?\s*(?:a|per|\/|each)\s*week/g,
  /(?:working\s+hours|weekly\s+hours|hours\s+of\s+work)\s*(?:are|is|of|:|-)?\s*(\d{1,2})()\s*hours?\b/g,
  /\b(\d{1,2})()[- ]hours?\s+(?:a|per)\s+week/g,
];

function weeklyHours(folded: string): string | null {
  const found = new Set<string>();
  for (const re of HOURS_RES) {
    for (const m of folded.matchAll(re)) {
      const a = Number(m[1]);
      const b = m[2] ? Number(m[2]) : null;
      if (a < 4 || a > 60 || (b != null && (b <= a || b > 60))) continue;
      found.add(b != null ? `${a}-${b}` : String(a));
    }
  }
  if (found.size !== 1) return null;
  return `${[...found][0]} hours a week`;
}

const NO_SHIFT_RE = /\b(?:no|without|excluding)\s+(?:night\s+)?(?:shifts?|night\s+duty|night\s+calls?)\b/;
const SHIFT_RE = /\bshifts?\b|\brota(?:s|tional)?\b|\b24[- ]?hours?\s+(?:service|coverage|duty)\b|\bround[- ]the[- ]clock\b|\bon[- ]call\b/;
const NIGHT_RE = /\bnight\s+(?:shifts?|duty|duties|calls?)\b|\bnights\b|\bovernight\b/;
const WEEKEND_RE = /week[- ]?ends?|public\s+holidays?|bank\s+holidays?/;
const FULL_RE = /full[- ]?time/;
const PART_RE = /part[- ]?time/;

/** "Full-time, shift work", "Part-time", "40 hours a week, shift work (including nights)"... or null. */
export function extractSchedule(text: string, contract?: string | null): string | null {
  const folded = foldText(`${text}\n${contract ?? ""}`);
  const hours = weeklyHours(folded);
  const full = FULL_RE.test(folded);
  const part = PART_RE.test(folded);
  const load = hours ?? (full && !part ? "Full-time" : part && !full ? "Part-time" : null);

  let shift: string | null = null;
  if (!NO_SHIFT_RE.test(folded) && SHIFT_RE.test(folded)) {
    const extras: string[] = [];
    if (NIGHT_RE.test(folded)) extras.push("nights");
    if (WEEKEND_RE.test(folded)) extras.push("weekends");
    shift = extras.length ? `shift work (including ${extras.join(" and ")})` : "shift work";
  }
  if (load && shift) return `${load}, ${shift}`;
  if (shift) return shift.charAt(0).toUpperCase() + shift.slice(1);
  return load;
}

// ---------- Where you will work ----------

type VenueRule = { re: RegExp; label: string };

/** Order = priority; the first "dominant" group that matches is the only one returned. */
const DOMINANT_VENUES: VenueRule[] = [
  { re: /veterinary\s+(?:clinic|hospital|centre|center)/, label: "Veterinary clinic" },
  { re: /\bcorrectional\s+(?:centre|center|facility)|\bprison\b|\bpenitentiary\b/, label: "Correctional facility" },
  { re: /dental\s+(?:clinic|centre|center|practice|hospital)/, label: "Dental clinic" },
];

const VENUES: VenueRule[] = [
  { re: /\bhospitals?\b|teaching\s+hospital|specialist\s+hospital|medical\s+cent(?:re|er)|\bfmc\b|\bluth\b|\buth\b/, label: "Hospital" },
  { re: /(?<!primary\s)(?<!community\s)\bclinics?\b(?!\s+(?:records|notes))|\bhealth\s+centre\b|\bmaternity\s+home\b|\bnursing\s+home\b/, label: "Clinic" },
  { re: /primary\s+health\s*(?:care)?\s*cent(?:re|er)s?|\bphcs?\b|health\s+post|dispensar(?:y|ies)/, label: "Primary health centre" },
  { re: /\bcommunity\b|\boutreach\b|\bhome[- ]care\b|\bhome\s+visits?\b|\bfield\s+(?:work|sites?)\b/, label: "Community and outreach" },
  { re: /\blaborator(?:y|ies)\b|\bdiagnostic\s+cent(?:re|er)s?\b/, label: "Laboratory" },
  { re: /\bpharmac(?:y|ies)\b|\bchemist\b/, label: "Pharmacy" },
];

const PUBLIC_BODY_RE = /^(?:federal\s+medical|federal\s+teaching|state\s+hospitals?|state\s+ministry|ministry\s+of\s+health|hospitals?\s+management\s+board|primary\s+health\s+care\s+(?:development|board))/;

/** Type of facility when the text says so clearly (max 2). */
export function extractVenue(
  text: string,
  company?: string | null,
  isPublic = false,
): string | null {
  // Recruitment agencies: the facility belongs to the client and is usually not clear.
  if (/recruitment\s+(?:agency|firm|consult)|staffing|talent\s+(?:acquisition|solutions)|headhunt/i.test(company ?? "")) return null;
  const head = foldText(`${company ?? ""}\n${text}`).slice(0, 500);
  const dominant = DOMINANT_VENUES.find((rule) => rule.re.test(head));
  if (dominant) return dominant.label;
  const hits = VENUES.map((rule) => ({ rule, m: rule.re.exec(head) }))
    .filter((x): x is { rule: VenueRule; m: RegExpExecArray } => x.m !== null)
    .sort((a, b) => a.m.index - b.m.index);
  if (hits.length > 2) return null;
  if (hits.length > 0) {
    return hits.map((h, i) => (i === 0 ? h.rule.label : lowerFirst(h.rule.label))).join(", ");
  }
  if (isPublic && PUBLIC_BODY_RE.test(foldText(company ?? ""))) return "Public health facility";
  return null;
}

// ---------- Experience ----------

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10,
};
const NUM = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|ten)";

function toNumber(raw: string): number | null {
  const n = /^\d+$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
  return n && n >= 1 && n <= 15 ? n : null;
}

const YEARS_A_RE = new RegExp(
  `(?:at\\s+least|minimum(?:\\s+of)?|min\\.?)\\s+${NUM}\\s*(?:\\(\\d+\\)\\s*)?\\+?\\s*years?(?:['']s)?\\s+(?:of\\s+)?(?:[a-z-]+\\s+){0,4}?(?:experience|post[- ]qualification)`,
);
const YEARS_B_RE = new RegExp(
  `${NUM}\\s*\\+?\\s*years?(?:['']s)?\\s+(?:of\\s+)?(?:[a-z-]+\\s+){0,4}?(?:experience|post[- ]qualification)`,
);
const YEARS_C_RE = new RegExp(
  `experience\\s+(?:of\\s+)?(?:at\\s+least\\s+|minimum\\s+(?:of\\s+)?)?${NUM}\\s*\\+?\\s*years?`,
);
const PREFERRED_RE = /prefer\w*|desirable|an\s+advantage|added\s+advantage|would\s+be\s+an\s+asset|is\s+a\s+plus/;
const ENTRY_RE =
  /fresh\s+graduates?\s+(?:are\s+)?(?:welcome|encouraged|can\s+apply)|newly\s+qualified|entry[- ]level|graduate\s+trainee|no\s+(?:prior\s+|previous\s+)?(?:work\s+)?experience\s+(?:is\s+)?(?:required|needed|necessary)|without\s+(?:prior\s+)?experience/;

/** "2 years", "2 years (preferred)", "Fresh graduates welcome"... or null. */
export function extractExperience(text: string): string | null {
  const folded = foldText(text);
  const entry = ENTRY_RE.exec(folded);
  if (entry) {
    return /graduate|qualified|trainee/.test(entry[0]) ? "Fresh graduates welcome" : "No experience required";
  }
  const match = YEARS_A_RE.exec(folded) ?? YEARS_B_RE.exec(folded) ?? YEARS_C_RE.exec(folded);
  if (!match) return null;
  const years = toNumber(match[1]);
  if (!years) return null;
  const around = folded.slice(
    Math.max(0, (match.index ?? 0) - 60),
    (match.index ?? 0) + match[0].length + 60,
  );
  const label = years === 1 ? "1 year" : `${years} years`;
  return PREFERRED_RE.test(around) ? `${label} (preferred)` : label;
}

// ---------- Specialty ----------

const SPECIALTY_RES = [
  /\b(?:consultant|registrar|senior\s+registrar|specialist|medical\s+officer|resident\s+doctor)\s*[–-]\s*([^—–]+?)(?:\s+[—–]\s|$)/i,
  /\b(?:consultant|specialist|registrar)\s+in\s+([^—–,()]+?)(?:\s+[—–-]\s|[,()]|$)/i,
  /\bspecialis(?:ing|ation|ing)\s+in\s+([^—–,()]+?)(?:\s+[—–-]\s|[,()]|$)/i,
  /\b(?:specialty|speciality|department|unit)\s*[:–-]\s*([^—–,()]+?)(?:\s+[—–-]\s|[,()]|$)/i,
];

/** Specialty named in the title ("Consultant - Cardiology" -> "Cardiology"). */
export function specialtyFromTitle(title: string): string | null {
  for (const re of SPECIALTY_RES) {
    const m = re.exec(title);
    if (!m) continue;
    const value = m[1].replace(/\s+/g, " ").replace(/[\s.,;:-]+$/, "").trim();
    if (value.length < 4 || value.length > 42) continue;
    if (/\d/.test(value) || /^(?:role|position|post)\b/i.test(value) || /\b(?:in|of|and|for|the|at)$/i.test(value)) continue;
    return value.charAt(0).toLocaleUpperCase("en") + value.slice(1);
  }
  return null;
}

// ---------- Sector ----------

/** "Public", "Private", "NGO & International". */
export function sectorLabel(job: { sector: string; company: string }): string {
  return job.sector;
}

// ---------- Place ----------

function usefulValue(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  return !text || ["tbc", "not specified", "not stated", "n/a", "-"].includes(foldText(text)) ? null : text;
}

/** "Ikeja, Lagos" (city + state when they differ). */
export function locationLabel(job: { city?: string | null; district?: string | null }): string | null {
  const city = usefulValue(job.city);
  const district = usefulValue(job.district);
  // "Igbobi, Lagos" + state "Lagos": do not repeat the state when the city already ends with it.
  if (city && district && foldText(city).split(/,\s*/).pop() === foldText(district)) return city;
  if (city && district && foldText(city) !== foldText(district)) return `${city}, ${district}`;
  return city ?? district;
}
