/**
 * Splits the "What we offer" section (benefits) out of the description so it can be shown
 * separately. Pure function: if it does not find a clear heading followed by a list, the
 * description is left as it is.
 */
import { formatJobDescriptionText, type JobTextBlock } from "@/lib/format-job-text";
import { foldText } from "@/lib/display-title";

const OFFER_HEADING_RE =
  /^(?:what\s+we\s+offer|what\s+(?:we(?:'|)ll|we\s+will)\s+offer\s+you|we\s+offer|we\s+are\s+offering|(?:what(?:'s|\s+is)\s+)?in\s+it\s+for\s+you|why\s+(?:join|work\s+(?:with|for)|choose)\s+us|benefits(?:\s+and\s+perks)?|perks|(?:remuneration|compensation|salary)\s+and\s+benefits|our\s+offer|what\s+you(?:'|)ll\s+get)\b/;

/** Raw headings (not recognised by format-job-text) that open the section. */
function isOfferHeading(text: string): boolean {
  const folded = foldText(text).replace(/[:?]+$/, "").trim();
  return folded.length <= 60 && OFFER_HEADING_RE.test(folded);
}

/**
 * Legal boilerplate lines from recruitment agencies, removed only when the whole line is exactly
 * this (licence numbers, equal-opportunity sentences, pointers to the privacy notice).
 */
const BOILERPLATE_RES: RegExp[] = [
  /^(?:this\s+(?:advert|vacancy|position|recruitment)|we\s+are|[\p{L} .&']{3,50}\s+is)\s+an?\s+equal\s+opportunit(?:y|ies)\s+employer[^\n]{0,120}$/iu,
  /^(?:all\s+)?(?:qualified\s+)?(?:candidates|applicants)[^\n]{0,60}(?:regardless\s+of|without\s+(?:regard|discrimination))[^\n]{0,100}$/i,
  /^(?:by\s+applying|applicants)[^\n]{0,60}privacy\s+(?:notice|policy)[^\n]{0,120}$/i,
  /^(?:licen[cs]e|registration|rc)\s*(?:no\.?|number|#)\s*:?\s*[\w\/.\-– ]{0,30}$/i,
];

function isBoilerplate(text: string): boolean {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= 160 && BOILERPLATE_RES.some((re) => re.test(line));
}

function blockKey(block: JobTextBlock): string {
  const text = block.type === "list" ? block.items.join("|") : block.text;
  return `${block.type === "list" ? "l" : "t"}:${foldText(text).replace(/[^a-z0-9|]+/g, " ").trim()}`;
}

/**
 * Cleans the blocks: removes agency boilerplate and repeated blocks
 * (some sources duplicate the text); the first occurrence stays.
 */
export function cleanBlocks(blocks: JobTextBlock[]): JobTextBlock[] {
  const seen = new Set<string>();
  const out: JobTextBlock[] = [];
  for (const block of blocks) {
    if (block.type !== "list" && isBoilerplate(block.text)) continue;
    const key = blockKey(block);
    if (key.length > 4 && seen.has(key)) continue;
    seen.add(key);
    out.push(block);
  }
  return out;
}

export function splitOffering(raw: string): { blocks: JobTextBlock[]; offering: string[] } {
  const blocks = cleanBlocks(formatJobDescriptionText(raw));
  for (let i = 0; i < blocks.length - 1; i++) {
    const block = blocks[i];
    const text = block.type === "heading" || block.type === "paragraph" ? block.text : null;
    const next = blocks[i + 1];
    if (text && isOfferHeading(text) && next.type === "list" && next.items.length >= 2) {
      const rest = blocks.filter((_, index) => index !== i && index !== i + 1);
      return { blocks: rest, offering: next.items };
    }
  }
  return { blocks, offering: [] };
}
