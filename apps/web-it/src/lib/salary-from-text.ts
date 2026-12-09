/**
 * Retribuzione scritta nel testo dell'annuncio (descrizione), quando la fonte non la mette nel campo
 * `salary`. Esempi reali: «Retribuzione annua: 24000€ - 30000€», «Range RAL € 22-23 k»,
 * «Stipendio lordo mensile: 1900€», «compenso di 18€ all'ora».
 *
 * Regole (meglio nessun dato che un dato sbagliato):
 * - l'importo deve seguire una parola di retribuzione (RAL, retribuzione, stipendio, compenso,
 *   trattamento economico, annual salary) nella stessa frase;
 * - l'unità (ora/mese/anno) deve essere scritta, mai indovinata dall'importo;
 * - bonus, variabile, indennità, welfare, rimborsi: scartati;
 * - fuori dagli intervalli plausibili, o con un intervallo troppo largo: scartato.
 *
 * Restituisce un testo nel formato del campo `salary` («24.000 € – 30.000 € lordi/anno»),
 * letto da parseAnnouncedSalary (card, pagina, JSON-LD baseSalary).
 */

type Unit = "HOUR" | "MONTH" | "YEAR";

/** EUR lordi. MONTH sotto 10.000: sopra, parseAnnouncedSalary lo leggerebbe come annuo. */
const PLAUSIBLE: Record<Unit, [number, number]> = {
  HOUR: [7, 150],
  MONTH: [800, 9999],
  YEAR: [10000, 250000],
};

const KEYWORD =
  /\b(?:range\s+)?ral\b|\bretribuzion[ei](?!\s+variabil)(?:\s+(?:annua|oraria|mensile|lorda|fissa|iniziale|base|di\s+partenza)){0,2}|\bstipendio(?:\s+(?:lordo|base))?(?:\s+mensile)?|\bcompens[oi](?!\s+variabil)(?:\s+(?:orario|mensile|annuo|lordo))?|\btrattamento\s+economico|\bannual\s+salary/gi;

/** Fine della frase: a capo, «; », «. Maiuscola», « + » (quello che segue è un extra). */
const SENTENCE_END = /\n|;|\.\s+(?=[A-ZÀ-Ü])|\s\+\s|\s\+(?=\s*\d)|\|/;

/** Tra la parola chiave e l'importo: se compare uno di questi, l'importo non è la retribuzione. */
const NOT_PAY =
  /bonus|premi[oa]?\b|welfare|buon[oi]\s+pasto|indennit|rimbors|variabil|una\s+tantum|incentiv|maggiorazion|benefit|straordinar|reperibilit|gettone/i;

const AMOUNT =
  /(?<![\d.,])(€\s*)?(\d{1,3}(?:([.,  ])\d{3})(?:\3\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d])(\s*k\b)?(\s*(?:€|euro\b|eur\b))?/gi;

/** «24.000 - 26.000», «da 1.700 a 1.900», «tra i 25k e i 28k», «da 40.000€ sino ad un massimo di 50.000€». */
const RANGE_GLUE =
  /^\s*(?:€|euro|eur)?\s*(?:-|–|—|\/|\ba\b|\be\b|(?:fino|sino)\s+ad?(?:\s+un\s+massimo\s+di)?)(?:\s+(?:i|gli))?\s*$/i;

type Token = { value: number; euro: boolean; moneyShaped: boolean; start: number; end: number };

function toNumber(raw: string) {
  const grouped = raw.match(/^(\d{1,3})([.,  ])(\d{3}(?:\2\d{3})*)(?:[.,](\d{1,2}))?$/);
  if (grouped) {
    const int = Number(grouped[1] + grouped[3].split(grouped[2]).join(""));
    return grouped[4] ? int + Number(`0.${grouped[4]}`) : int;
  }
  return Number(raw.replace(",", "."));
}

function tokens(window: string): Token[] {
  const out: Token[] = [];
  for (const m of window.matchAll(AMOUNT)) {
    const raw = m[2];
    const k = Boolean(m[4]);
    let value = toNumber(raw);
    if (!Number.isFinite(value)) continue;
    if (k && value < 1000) value *= 1000;
    const digits = raw.replace(/[^\d]/g, "");
    out.push({
      value,
      euro: Boolean(m[1] || m[5]),
      // Senza «€» vale solo un importo con le migliaia separate, con «k» o con 5+ cifre:
      // esclude «livello 4», «38 ore», «13 mensilità», «CCNL 2019».
      moneyShaped: k || Boolean(m[3]) || digits.length >= 5,
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
    });
  }
  return out;
}

const UNIT_TESTS: [Unit, RegExp][] = [
  ["HOUR", /orari[oa]?\b|\b(?:all|l)['’]ora\b|\/\s*(?:ora|h)\b|\b(?:per|ogni)\s+ora\b/i],
  // «mensilità» (13ª/14ª) non dice l'unità: «RAL 22 k su 13 mensilità» è annua.
  ["MONTH", /mensil[ei]\b|\bmese\b|\bmonthly\b/i],
  ["YEAR", /\bral\b|annu[oaie]\b|\banno\b|\bannual\b/i],
];

function unitOf(keyword: string, text: string): Unit | null {
  for (const [unit, rx] of UNIT_TESTS) if (rx.test(keyword)) return unit;
  const found = UNIT_TESTS.filter(([, rx]) => rx.test(text)).map(([unit]) => unit);
  return found.length === 1 ? found[0] : null;
}

function formatAmount(value: number) {
  const fixed = Number.isInteger(value) ? String(value) : value.toFixed(2);
  const [int, dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dec ? `${grouped},${dec}` : grouped;
}

const UNIT_SUFFIX: Record<Unit, string> = { HOUR: " all'ora", MONTH: " al mese", YEAR: "/anno" };

function fromWindow(keyword: string, window: string): string | null {
  const list = tokens(window);
  for (let i = 0; i < list.length; i += 1) {
    const first = list[i];
    const before = window.slice(0, first.start);
    if (NOT_PAY.test(before)) return null;
    const second = list[i + 1];
    const isRange = second != null && RANGE_GLUE.test(window.slice(first.end, second.start));
    const group = isRange ? [first, second] : [first];
    // «RAL 29-30K», «€ 22-23 k»: la «k» sul secondo vale anche per il primo.
    if (isRange && second.value >= 1000 && first.value < 1000 && first.value * 1000 <= second.value) {
      first.value *= 1000;
      first.moneyShaped = second.moneyShaped;
    }
    const valid = group.some((t) => t.euro) || group.every((t) => t.moneyShaped);
    if (!valid) continue;
    const lastEnd = group[group.length - 1].end;
    const unitText = window.slice(0, Math.min(window.length, lastEnd + 40));
    const unit = unitOf(keyword, unitText);
    if (!unit) return null;
    const [lo, hi] = PLAUSIBLE[unit];
    const values = group.map((t) => t.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (min < lo || max > hi || max > min * 2.5) return null;
    const gross = /lord|\bral\b|gross/i.test(keyword + unitText) ? " lordi" : "";
    const amount = min === max ? `${formatAmount(min)} €` : `${formatAmount(min)} € – ${formatAmount(max)} €`;
    return `${amount}${gross}${UNIT_SUFFIX[unit]}`;
  }
  return null;
}

export function salaryFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  for (const m of text.matchAll(KEYWORD)) {
    const keyword = m[0];
    const rest = text.slice((m.index ?? 0) + keyword.length, (m.index ?? 0) + keyword.length + 140);
    const end = rest.search(SENTENCE_END);
    const window = end >= 0 ? rest.slice(0, end) : rest;
    const found = fromWindow(keyword, window);
    if (found) return found;
  }
  return null;
}
