/**
 * Tolerant search: ignores case, accents, simple plurals and -ing/-ed endings. Job text and the
 * search query go through the same path (lower case, no diacritics, only letters/numbers) and each
 * word is reduced to a stem (light, conservative stemmer, minimum 4 letters). A job matches if ALL
 * the relevant words of the query (ignoring stopwords such as "of", "the", "and") appear, in any
 * order. A few healthcare synonyms (physician = doctor, pharmacist = pharmacy, CHEW...) are
 * canonicalised on both sides.
 */
export type SearchLang = "en";

const STOPWORDS: Record<SearchLang, Set<string>> = {
  en: new Set(["a", "an", "and", "or", "of", "the", "in", "on", "at", "for", "to", "with", "by", "from", "as", "is", "are"]),
};

const MIN_STEM = 4;

/** Lower case, no accents, and everything that is not a letter/number becomes a space. */
export function foldText(text: string, lang: SearchLang = "en"): string {
  return text
    .toLocaleLowerCase(lang)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Synonyms useful for Nigerian healthcare jobs (applied in order, on already folded text). */
const SYNONYMS: Array<[RegExp, string]> = [
  [/\bphysicians?\b/g, "doctor"],
  [/\bmedical officers?\b/g, "doctor"],
  [/\bdr\b/g, "doctor"],
  [/\bpharmacists?\b/g, "pharmacy"],
  [/\blaborator(?:y|ies)\b/g, "lab"],
  [/\b(?:medical )?lab scientists?\b/g, "lab scientist"],
  [/\b(?:junior )?community health extension workers?\b/g, "chew"],
  [/\bjchews?\b/g, "chew"],
  [/\bhouse ?officers?\b|\bhousemen\b|\bhouseman\b|\bhousemanship\b/g, "house officer"],
  [/\bmidwi(?:ves|fe|fery)\b/g, "midwife"],
  [/\bradiograph(?:ers?|y)\b/g, "radiography"],
  [/\bphysiotherapists?\b/g, "physiotherapy"],
  [/\bdentists?\b/g, "dentistry"],
];

function canonical(folded: string): string {
  let out = folded;
  for (const [re, repl] of SYNONYMS) out = out.replace(re, repl);
  return out;
}

function replaceEnding(word: string, ending: string, repl: string): string | null {
  if (word.length - ending.length + repl.length < MIN_STEM) return null;
  return word.endsWith(ending) ? word.slice(0, -ending.length) + repl : null;
}

/** Plural only: "pharmacies" -> "pharmacy", "benches" -> "bench", "nurses" -> "nurse". */
function singular(word: string): string {
  const ies = replaceEnding(word, "ies", "y");
  if (ies) return ies;
  if (/(?:ch|sh|ss|x|z)es$/.test(word)) return replaceEnding(word, "es", "") ?? word;
  if (word.endsWith("s") && !/(?:ss|us|is)$/.test(word) && word.length - 1 >= MIN_STEM) return word.slice(0, -1);
  return word;
}

/**
 * "Light" form (plural only) for the description: there "nursing" appears in "nursing home visits"
 * and must not bring every job when searching "nurse". In title/employer/profession the stem is used.
 */
export function lightWord(word: string, _lang: SearchLang = "en"): string {
  if (word.length <= MIN_STEM || /^\d+$/.test(word)) return word;
  return singular(word);
}

/** Description text in light form, with spaces at the ends. */
export function lightText(text: string, lang: SearchLang = "en"): string {
  const folded = canonical(foldText(text, lang));
  if (!folded) return " ";
  return ` ${folded.split(" ").map((w) => lightWord(w, lang)).join(" ")} `;
}

/** Stem of an already folded word (no accents, lower case). */
export function stemWord(word: string, _lang: SearchLang = "en"): string {
  if (word.length <= MIN_STEM || /^\d+$/.test(word)) return word;
  let w = singular(word);
  w = replaceEnding(w, "ied", "y") ?? replaceEnding(w, "ing", "") ?? replaceEnding(w, "ed", "") ?? w;
  w = replaceEnding(w, "e", "") ?? w;
  return w;
}

/** Job text reduced to stems, with spaces at the ends: " nurs doctor lab ". */
export function stemmedText(text: string, lang: SearchLang = "en"): string {
  const folded = canonical(foldText(text, lang));
  if (!folded) return " ";
  return ` ${folded.split(" ").map((w) => stemWord(w, lang)).join(" ")} `;
}

export type ParsedQuery = {
  /** Stems that must all appear. */
  stems: string[];
  /** Light form (plural only) of each word, for the description. */
  lights: string[];
  /** Whole (folded) word of each stem, for prefix search while typing. */
  words: string[];
  folded: string;
};

export function parseQuery(raw: string, lang: SearchLang = "en"): ParsedQuery {
  const folded = canonical(foldText(raw, lang));
  const all = folded ? folded.split(" ") : [];
  const meaningful = all.filter((w) => !STOPWORDS[lang].has(w));
  const words = meaningful.length ? meaningful : all;
  return { stems: words.map((w) => stemWord(w, lang)), lights: words.map((w) => lightWord(w, lang)), words, folded };
}

/** Do all the query words appear (as stem, or in light form) in the already reduced text? */
export function stemmedHasAll(stemmed: string, q: ParsedQuery): boolean {
  for (let i = 0; i < q.stems.length; i++) {
    const stem = q.stems[i];
    if (stemmed.includes(` ${stem} `) || stemmed.includes(` ${q.lights[i]} `)) continue;
    // Word without a recognised ending (e.g. "physiother"): accepted as a prefix.
    if (q.words[i] === stem && stem.length >= 6 && stemmed.includes(` ${stem}`)) continue;
    return false;
  }
  return true;
}
