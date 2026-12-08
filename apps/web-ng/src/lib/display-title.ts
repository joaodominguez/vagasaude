/**
 * "Clean" title shown to the user (H1, cards). Pure functions, no dependencies:
 * they do not alter slug, URL, <title> or JSON-LD (the original `job.title`
 * stays the source of truth).
 */

/** Strips accents and lower-cases, for tolerant comparisons. */
export function foldText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Connecting words that stay lower case when the title is in capitals. */
const SMALL_WORDS = new Set([
  "a", "an", "and", "or", "of", "the", "in", "on", "at", "for", "to", "with", "by", "from", "as", "per", "&",
]);

/** "REGISTERED NURSE ICU" -> "Registered Nurse ICU". */
export function fromAllCaps(text: string): string {
  let first = true;
  return text.replace(/(['’])?[\p{L}\p{N}]+/gu, (token, apostrophe?: string) => {
    const isFirst = first;
    first = false;
    const word = apostrophe ? token.slice(1) : token;
    const lower = word.toLocaleLowerCase("en");
    if (/^\d/.test(word)) return token;
    if (apostrophe) return apostrophe + lower;
    // Short acronyms (RN, ICU, CHEW) stay upper case, except connecting words.
    if (word.length <= 3 && word.length > 1 && !SMALL_WORDS.has(lower)) return word;
    if (word.length <= 1) return isFirst ? lower.toLocaleUpperCase("en") : lower;
    if (!isFirst && SMALL_WORDS.has(lower)) return lower;
    return lower.charAt(0).toLocaleUpperCase("en") + lower.slice(1);
  });
}

/** Only upper-case letters (at least 4 letters): an ALL CAPS title. */
function isAllCaps(text: string): boolean {
  const letters = text.replace(/[^\p{L}]/gu, "");
  return (
    letters.length >= 4 &&
    letters === letters.toLocaleUpperCase("en") &&
    letters !== letters.toLocaleLowerCase("en")
  );
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Loose dashes/colons/bars/spaces at the ends. */
function trimEdges(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:|,;·]+/, "")
    .replace(/[\s\-–—:|,;·]+$/, "")
    .trim();
}

function tokens(text: string): string[] {
  return foldText(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4 || /^\d+$/.test(word));
}

/**
 * Titles like "Staff Nurse - General Hospital Ikeja". The " - <employer>" suffix repeats the
 * employer already shown under the title: it is removed only if it shares at least one word with
 * the employer (or the city) of the job.
 */
function stripEntitySuffix(
  title: string,
  place?: { company?: string | null; city?: string | null; district?: string | null },
): string {
  const match = title.match(/^(.*\S)\s+[—–]\s+([^—–]{2,90})$/);
  if (!match) return title;
  const tail = tokens(match[2]);
  if (tail.length === 0) return title;
  const known = new Set(
    [place?.company, place?.city, place?.district].flatMap((value) => tokens(value ?? "")),
  );
  return tail.some((word) => known.has(word)) ? match[1] : title;
}

/**
 * Title to show:
 *  1. removes the " - <employer>" suffix when the employer is already shown;
 *  2. removes a trailing " - <city>" when it is the city (or state) of the job;
 *  3. converts ALL CAPS titles to normal case;
 *  4. removes loose spaces and dashes.
 * If the cleaning empties the title, returns the original, tidied.
 */
export function displayTitle(
  title: string,
  place?: { company?: string | null; city?: string | null; district?: string | null },
): string {
  const original = trimEdges(title || "");
  let out = stripEntitySuffix(original, place);

  for (const name of [place?.city, place?.district]) {
    if (!name) continue;
    const suffix = new RegExp(String.raw`\s*[\-–—|,]\s*${escapeRegExp(name)}\s*$`, "i");
    if (suffix.test(out)) {
      out = trimEdges(out.replace(suffix, ""));
    } else {
      const m = out.match(/\s*[\-–—|,]\s*([^\-–—|,]+)$/);
      if (m && foldText(m[1]).trim() === foldText(name).trim()) {
        out = trimEdges(out.slice(0, out.length - m[0].length));
      }
    }
  }

  out = trimEdges(out);
  if (isAllCaps(out)) out = fromAllCaps(out);
  if (!out) return original;
  return out.charAt(0).toLocaleUpperCase("en") + out.slice(1);
}

/**
 * For cards: kept for compatibility with the earlier multi-post "notice" titles. Adverts here are single
 * jobs, so the title is returned unchanged and no number of posts is extracted.
 */
export function compactBandoTitle(title: string): { title: string; posts: number | null } {
  return { title, posts: null };
}

/** Does the title already mention the place? */
export function titleMentionsPlace(title: string, place: string): boolean {
  if (!place) return true;
  return foldText(title).includes(foldText(place).trim());
}
