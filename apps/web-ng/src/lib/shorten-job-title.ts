/**
 * Light cleaning of job titles (English).
 *
 * Nigerian adverts have reasonably short titles, so there is no bureaucratic shortening here: this only
 * normalises spaces, trailing ellipses, trailing noise such as "- Apply Now" / "(Urgent)", long ALL CAPS
 * titles (converted to Title Case) and broken tails. It never invents text.
 */
import { fromAllCaps } from "./display-title";

const WHITESPACE_RE = /\s+/g;
const ELLIPSIS_RE = /(?:…|\.{2,})\s*$/;

/** Connectors that cannot end a truncated title ("Nurse of", "... and"). */
const TRAILING_CONNECTOR_RE = /\s+(?:of|in|for|at|and|the|a|an|with|to|on|or|by|from|&)$/i;

/** Trailing noise: "- Apply Now", "| Job Vacancy", "(Urgent)", "- Hiring Now". */
const TRAILING_NOISE_RE =
  /(?:\s*[-–—|:]\s*|\s*\(\s*)(?:apply\s+now|hiring(?:\s+now)?|urgent(?:ly)?(?:\s+(?:hiring|needed|recruitment|vacancy))?|job\s+(?:vacancy|opening|alert)|vacanc(?:y|ies)|jobs?\s+in\s+nigeria|new\s+vacancy|now\s+hiring)\s*\)?\s*$/i;

/** Titles of this many letters or more, all upper case, are converted to Title Case. */
const ALL_CAPS_MIN_LETTERS = 12;

/** Tidies the end of truncated titles: "Nurse in", "( )", trailing commas. */
export function tidyTitleEnd(text: string): string {
  let out = text.replace(/\(\s*\)/g, "").replace(/\s+,/g, ",");
  const ellipsis = /…$/.test(out);
  out = out.replace(/…$/, "");
  let prev: string;
  do {
    prev = out;
    out = out
      .replace(/[\s,;:—\-–―/]+$/g, "")
      .replace(TRAILING_CONNECTOR_RE, "");
  } while (out !== prev);
  out = out.replace(/\s{2,}/g, " ").trim();
  if (out.length < 3) return text;
  return ellipsis ? `${out}…` : out;
}

function isLongAllCaps(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, "");
  return letters.length >= ALL_CAPS_MIN_LETTERS && letters === letters.toUpperCase();
}

/** Limit 130 characters; longer titles are cut at a word boundary with an ellipsis. */
export function shortenJobTitle(title: string, maxLen = 130): string {
  let out = (title || "").trim().replace(WHITESPACE_RE, " ").replace(ELLIPSIS_RE, "");
  const withoutNoise = out.replace(TRAILING_NOISE_RE, "").trim();
  if (withoutNoise.length >= 3) out = withoutNoise;
  if (isLongAllCaps(out)) out = fromAllCaps(out);
  if (out.length > maxLen) {
    out = out.slice(0, maxLen - 1).replace(/[ ,;—\-]+$/g, "") + "…";
  }
  return tidyTitleEnd(out);
}
