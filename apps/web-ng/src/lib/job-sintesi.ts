/**
 * Testo «In sintesi» della scheda offerta (N3): frasi brevi costruite solo dai campi
 * dell'offerta. Niente IA e niente dati inventati: ogni frase compare solo se il dato c'è.
 * La forma delle frasi varia in modo deterministico (hash dello slug), non a caso.
 */
import type { Job } from "@/lib/jobs";
import { foldText } from "@/lib/display-title";
import { specialtyFromTitle } from "@/lib/job-facts";
import { classifyJob, type JobType } from "@/lib/job-type";
import { inRegione } from "@/lib/it-locative";

export type JobSintesi = {
  /** Paragrafi di testo semplice (il primo è il riassunto dell'offerta). */
  paragraphs: string[];
};

// Articolo indeterminativo per ogni tipo di offerta.
const KIND_PHRASE: Record<JobType, string> = {
  concorso: "un concorso pubblico",
  graduatoria: "una graduatoria",
  mobilita: "un avviso di mobilità",
  tempo_determinato: "un avviso a tempo determinato",
  incarico: "un incarico libero-professionale",
  offerta: "un'offerta di lavoro",
};

const AGENCY_RE = /agenzia per il lavoro|randstad|adecco|manpower|gi group|umana|synergie|openjobmetis/i;

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Numero di posti, solo se il titolo lo dice («15 posti», «1 posto»). */
export function seatsFromTitle(title: string): number | null {
  const m = /(?<![\d/.])\b(\d{1,3})\s+post[oi]\b/i.exec(title);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 500 ? n : null;
}


/** Dati di contesto già calcolati dalla pagina (conteggi reali sul catalogo, nome breve della fonte). */
export type SintesiContext = {
  sourceName?: string;
  /** Altre offerte aperte nella stessa professione e regione (questa esclusa). */
  sameAreaCount?: number;
  /** Offerte aperte dello stesso ente (questa inclusa). */
  employerCount?: number;
};

/** Nome dell'ente senza il suffisso «(agenzia per il lavoro)»: nel riassunto basta una volta il nome. */
function shortCompany(company: string | null | undefined): string {
  return (company ?? "").replace(/\s*\(agenzia per il lavoro\)\s*/i, " ").trim();
}

/**
 * Riassunto breve (03/12, UX): solo ciò che i chip e la tabella dei dati non dicono già — chi pubblica e
 * cosa, quante offerte simili ci sono nella stessa area/regione e presso lo stesso ente, e (per le agenzie)
 * chi gestisce la selezione. Sede, contratto, orario, scadenza, data e retribuzione restano nei chip, nella
 * tabella e nel riquadro laterale.
 */
export function buildJobSintesi(job: Job, ctx: SintesiContext = {}): JobSintesi | null {
  const type = classifyJob(job);
  const concorsoLike = type !== "offerta";
  const v = hash(job.slug);
  const company = shortCompany(job.company);
  if (!company) return null;
  const agency = AGENCY_RE.test(job.company ?? "") || job.source === "randstad";

  const seatsN = seatsFromTitle(job.title);
  const seats = seatsN ? (seatsN === 1 ? "1 posto" : `${seatsN} posti`) : null;
  const specialty = specialtyFromTitle(job.title);
  const area = job.profession && job.profession !== "Other" ? `«${job.profession}»` : null;
  const kind = KIND_PHRASE[type];
  const kindCap = kind.charAt(0).toUpperCase() + kind.slice(1);
  const tail =
    (seats ? ` per ${seats}` : "") +
    (area ? ` nell'area ${area}` : "") +
    (specialty && area ? ` (${specialty})` : "");

  // 1) Chi pubblica e cosa.
  let first: string;
  if (concorsoLike) {
    first = v % 2 === 0 ? `${company} ha pubblicato ${kind}${tail}.` : `${kindCap} di ${company}${tail}.`;
  } else {
    const form = v % 3;
    first =
      form === 0
        ? `${company} ha pubblicato ${kind}${tail}.`
        : form === 1
          ? `${kindCap} di ${company}${tail}.`
          : `${company} è alla ricerca di personale${area ? ` nell'area ${area}` : ""}${seats ? `, per ${seats}` : ""}${specialty && area ? ` (${specialty})` : ""}.`;
  }
  const sentences = [first];

  // 2) Contesto reale sul catalogo: altre offerte della stessa area e dello stesso ente.
  const district = job.district?.trim() && foldText(job.district) !== "da definire" ? job.district.trim() : null;
  const near = ctx.sameAreaCount ?? 0;
  const employerN = ctx.employerCount ?? 0;
  const parts: string[] = [];
  if (near > 0 && area) {
    const where = district ? ` ${inRegione(district)}` : "";
    parts.push(
      `${where.trim() ? `${where.trim().charAt(0).toUpperCase()}${where.trim().slice(1)} ` : ""}${near === 1 ? "c'è un'altra offerta aperta" : `ci sono altre ${near} offerte aperte`} nella stessa area`,
    );
  }
  if (employerN > 1) parts.push(`${company} ha in tutto ${employerN} offerte aperte su Offerte Sanità`);
  if (parts.length) sentences.push(`${parts.join("; ")}.`);

  // 3) Agenzie: chi gestisce la selezione (non è scritto altrove).
  if (agency) sentences.push("La selezione è gestita dall'agenzia, che contatta direttamente i profili in linea.");

  return { paragraphs: [sentences.join(" ")] };
}
