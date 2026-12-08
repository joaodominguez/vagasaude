/**
 * Formats the job text: turns lists pasted on one line
 * (e.g. "- A...- B...;- C") into readable blocks (paragraphs / bullet lists).
 */

export type JobTextBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

const HEADING_RE =
  /^(requirements?(?:\s+(?:for\s+the\s+(?:role|job|position)|and\s+qualifications?))?|(?:minimum\s+|essential\s+|academic\s+)?qualifications?(?:\s+and\s+(?:experience|requirements?))?|(?:key\s+)?responsibilit(?:y|ies)|(?:key\s+|main\s+)?dut(?:y|ies)|(?:job\s+)?(?:description|summary|purpose)|about\s+the\s+(?:role|job|position)|role\s+overview|skills(?:\s+and\s+(?:experience|competenc(?:y|ies)))?|(?:candidate\s+)?profile|experience|what\s+we\s+offer|we\s+offer|benefits|(?:remuneration|salary)(?:\s+and\s+benefits)?|(?:place|location)\s+of\s+work|how\s+to\s+apply|application\s+(?:procedure|process|deadline)|deadline)\s*:?\s*$/i;

export function formatJobDescriptionText(raw: string): JobTextBlock[] {
  const normalized = normalizeInlineLists(raw);
  const lines = normalized
    .split(/\n+/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);

  const blocks: JobTextBlock[] = [];
  let listItems: string[] = [];

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push({ type: "list", items: listItems });
    listItems = [];
  };

  for (const line of lines) {
    const bullet = matchBullet(line);
    if (bullet) {
      listItems.push(bullet);
      continue;
    }
    flushList();
    const heading = line.replace(/:$/, "").trim();
    if (HEADING_RE.test(heading) || HEADING_RE.test(line)) {
      blocks.push({ type: "heading", text: heading.replace(/:$/, "") });
      continue;
    }
    blocks.push({ type: "paragraph", text: line });
  }
  flushList();
  return blocks;
}

function matchBullet(line: string): string | null {
  const m = line.match(/^[-•*]\s+(.+)$/);
  if (m) return m[1].trim();
  const numbered = line.match(/^\d+[.)]\s+(.+)$/);
  if (numbered) return numbered[1].trim();
  return null;
}

/** Splits bullet lists pasted into the same paragraph. */
export function normalizeInlineLists(text: string): string {
  let out = text.replace(/\r/g, "");
  // ";- Item" / "; - Item"
  out = out.replace(/;\s*-\s+/g, "\n- ");
  // End of sentence/word + bullet with no line break: "nurse- Assist" / "hygiene.- Prepare"
  out = out.replace(
    /([a-zàáâãäåæçèéêëìíîïñòóôõöùúûüýÿ0-9)\]])\s*-\s+(?=[A-ZÁÀÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ])/gu,
    "$1\n- ",
  );
  // "text: - Item" in the middle of a paragraph
  out = out.replace(/:\s+-\s+/g, ":\n- ");
  // Space before a bullet already at the start of a relative line
  out = out.replace(/\s+-\s+(?=[A-ZÁÀÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ])/gu, "\n- ");
  return out;
}
