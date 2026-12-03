/**
 * Testo «In sintesi» della scheda offerta (N3): frasi brevi costruite solo dai campi
 * dell'offerta. Niente IA e niente dati inventati: ogni frase compare solo se il dato c'è.
 * La forma delle frasi varia in modo deterministico (hash dello slug), non a caso.
 */
import type { Job } from "@/lib/jobs";
import { foldText } from "@/lib/display-title";
import { announcedSalaryLabel, contractBesideType } from "@/lib/job-display";
import { extractSchedule, jobFullText, specialtyFromTitle } from "@/lib/job-facts";
import { classifyJob, isPublicJob, type JobType } from "@/lib/job-type";
import { inRegione } from "@/lib/it-locative";
import { jobProvince } from "@/lib/provinces";
import { careerEntry, careerForProfession, formatEurRound } from "@/lib/salary-tables";

export type JobSintesi = {
  /** Paragrafi di testo semplice (il primo è il riassunto dell'offerta). */
  paragraphs: string[];
  /** Riferimento retributivo del contratto (frase + link alla pagina stipendi). */
  salaryNote: { text: string; href: string } | null;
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

function lowerFirst(text: string) {
  return text.charAt(0).toLocaleLowerCase("it-IT") + text.slice(1);
}

const MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

/** «il 3 dicembre» (con l'anno solo se non è quello in corso). Stesso giorno del chip «Scade il…» (deadlineLabel). */
function longDate(date: Date, now: number): string {
  const day = date.getDate();
  const year = date.getFullYear() === new Date(now).getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${day === 8 || day === 11 ? "l'" : "il "}${day} ${MONTHS[date.getMonth()]}${year}`;
}

/** Giorni di calendario da oggi alla scadenza, con lo stesso calendario di deadlineLabel. */
function calendarDaysTo(date: Date, now: number): number {
  const today = new Date(now);
  return Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
      86_400_000,
  );
}

function deadlineSentence(job: Job, concorsoLike: boolean, now: number, isPublic = true): string | null {
  const noun = concorsoLike ? "Il bando" : "L'offerta";
  const date = job.expiresAt ? new Date(job.expiresAt) : null;
  const days = date && !Number.isNaN(date.getTime()) ? calendarDaysTo(date, now) : null;
  if (days === null || !date) {
    // Per i bandi l'assenza di scadenza è un'informazione utile; per le offerte private no.
    return concorsoLike && isPublic
      ? "Nei dati dell'annuncio non c'è una data di scadenza: controlla il bando sul sito dell'ente."
      : null;
  }
  if (days < 0) return null;
  const when = longDate(date, now);
  if (days === 0) return "La scadenza è oggi.";
  if (days === 1) return `${noun} scade domani.`;
  if (days <= 60) return `${noun} scade tra ${days} giorni, ${when}.`;
  return `La scadenza indicata è ${when}.`;
}

/** Dati di contesto già calcolati dalla pagina (conteggi reali sul catalogo, nome breve della fonte). */
export type SintesiContext = {
  sourceName?: string;
  /** Altre offerte aperte nella stessa professione e regione (questa esclusa). */
  sameAreaCount?: number;
  /** Offerte aperte dello stesso ente (questa inclusa). */
  employerCount?: number;
};

export function buildJobSintesi(job: Job, now = Date.now(), ctx: SintesiContext = {}): JobSintesi | null {
  const type = classifyJob(job);
  const isPublic = isPublicJob(job);
  const concorsoLike = type !== "offerta";
  const v = hash(job.slug);
  const company = job.company?.trim();
  if (!company) return null;
  const agency = AGENCY_RE.test(company) || job.source === "randstad";

  const seatsN = seatsFromTitle(job.title);
  const seats = seatsN ? (seatsN === 1 ? "1 posto" : `${seatsN} posti`) : null;
  const specialty = specialtyFromTitle(job.title);
  const area = job.profession && job.profession !== "Altro" ? `«${job.profession}»` : null;
  const kind = KIND_PHRASE[type];
  const kindCap = kind.charAt(0).toUpperCase() + kind.slice(1);

  const tail =
    (seats ? ` per ${seats}` : "") +
    (area ? ` nell'area ${area}` : "") +
    (specialty && area ? ` (${specialty})` : "");

  // 1) Chi pubblica e cosa.
  let first: string;
  if (concorsoLike) {
    first =
      v % 2 === 0
        ? `${company} ha pubblicato ${kind}${tail}.`
        : `${kindCap} di ${company}${tail}.`;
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

  // 2) Tipo di ente.
  if (isPublic) sentences.push("Il datore di lavoro è un ente pubblico.");
  else if (job.sector === "Accreditato") sentences.push("La struttura è privata accreditata.");
  else if (!agency) sentences.push("La struttura è privata.");

  // 3) Dove.
  let city = job.city?.trim() && foldText(job.city) !== "da definire" ? job.city.trim() : null;
  const district = job.district?.trim() && foldText(job.district) !== "da definire" ? job.district.trim() : null;
  // Quando la «città» è in realtà solo la regione, si parla di zona.
  if (city && district && foldText(city) === foldText(district)) city = null;
  if (city || district) {
    const province = jobProvince(job);
    const provincePart =
      city && province && foldText(province) !== foldText(city) ? `, in provincia di ${province}` : "";
    const region = district && foldText(district) !== foldText(city ?? "") ? `, ${inRegione(district)}` : "";
    if (city) {
      sentences.push(
        v % 2 === 0
          ? `La sede è ${city}${provincePart}${region}.`
          : `Il luogo di lavoro indicato è ${city}${provincePart}${region}.`,
      );
    } else if (district) {
      sentences.push(`L'annuncio riguarda la regione ${district}.`);
    }
  }

  // 4) Contratto e orario.
  const contract = contractBesideType(job);
  const schedule = extractSchedule(jobFullText(job), job.contract);
  const contractText = contract
    ? /^tempo\s/i.test(contract)
      ? `a ${lowerFirst(contract)}`
      : lowerFirst(contract)
    : null;
  if (contractText && schedule) {
    sentences.push(
      /^tempo\s/i.test(contract as string)
        ? `Il contratto è ${contractText}; orario: ${lowerFirst(schedule)}.`
        : `Tipo di contratto: ${contractText}; orario: ${lowerFirst(schedule)}.`,
    );
  } else if (contractText) {
    sentences.push(
      /^tempo\s/i.test(contract as string)
        ? `Il contratto è ${contractText}.`
        : `Tipo di contratto: ${contractText}.`,
    );
  } else if (schedule) {
    sentences.push(`Orario: ${lowerFirst(schedule)}.`);
  }

  // 5) Scadenza.
  const deadline = deadlineSentence(job, concorsoLike, now, isPublic);
  if (deadline) sentences.push(deadline);

  // 6) Retribuzione indicata nell'annuncio.
  const announced = announcedSalaryLabel(job.salary);
  if (announced) sentences.push(`L'annuncio indica una retribuzione di ${announced}.`);

  // 7) Pubblicazione e fonte.
  const pub = job.publishedAt ? new Date(job.publishedAt) : null;
  if (pub && !Number.isNaN(pub.getTime()) && pub.getTime() <= now) {
    sentences.push(
      ctx.sourceName
        ? `L'annuncio è stato pubblicato ${longDate(pub, now)} e rilevato dalla fonte ${ctx.sourceName}.`
        : `L'annuncio risulta pubblicato ${longDate(pub, now)}.`,
    );
  } else if (ctx.sourceName) {
    sentences.push(`L'annuncio è stato rilevato dalla fonte ${ctx.sourceName}.`);
  }

  // 8) Contesto reale sul catalogo: altre offerte della stessa area e dello stesso ente.
  const parts: string[] = [];
  const near = ctx.sameAreaCount ?? 0;
  const employerN = ctx.employerCount ?? 0;
  if (near > 0 && area) {
    const where = district ? ` ${inRegione(district)}` : "";
    parts.push(
      `nell'area ${area}${where} ${near === 1 ? "c'è al momento un'altra offerta aperta" : `ci sono al momento altre ${near} offerte aperte`}`,
    );
  }
  if (employerN > 1) parts.push(`${company} ha in tutto ${employerN} offerte aperte su Offerte Sanità`);
  if (parts.length) sentences.push(`Per confronto, ${parts.join(" e ")}.`);

  // 9) Come candidarsi (cambia secondo il tipo di datore di lavoro).
  const via = ctx.sourceName ? ` (${ctx.sourceName})` : "";
  if (isPublic && concorsoLike) {
    sentences.push(
      v % 2 === 0
        ? "La domanda si presenta di solito online sul portale dell'ente, entro la scadenza e con i documenti previsti dal bando: leggi il testo completo prima di inviarla."
        : "Per partecipare bisogna rispettare i requisiti e i termini del bando; la domanda si invia di norma attraverso la procedura online indicata dall'ente.",
    );
  } else if (agency) {
    sentences.push(
      `Per candidarti usa il link all'annuncio originale${via}: la selezione è gestita dall'agenzia, che contatta direttamente le persone in linea con il profilo.`,
    );
  } else {
    sentences.push(
      v % 2 === 0
        ? `Per candidarti usa il link all'annuncio originale${via}: contatti e modalità di selezione sono quelli indicati da chi ha pubblicato l'offerta.`
        : `La candidatura si invia dall'annuncio originale${via}; prima di inviarla controlla requisiti, sede e tipo di contratto indicati da chi ha pubblicato l'offerta.`,
    );
  }

  // Riferimento retributivo del contratto SSN (mai presentato come retribuzione dell'offerta).
  const career = careerForProfession(job.profession);
  let salaryNote: JobSintesi["salaryNote"] = null;
  if (career) {
    const entry = careerEntry(career);
    // Solo il valore «di partenza» (tredicesima inclusa), lo stesso del riquadro laterale: affiancare il minimo
    // tabellare (es. 4.167 €) a «parte da 5.432 €» confondeva.
    const spread = "";
    salaryNote = {
      text: `${isPublic ? "Per orientarti: nel" : "A titolo di confronto, nel"} SSN ${career.ssn.role} parte da circa ${formatEurRound(entry.monthlyEquivalent)} lordi al mese (${career.ssn.contract})${spread}. ${isPublic ? "È un riferimento contrattuale, non la retribuzione di questa offerta." : "Questa offerta non è del SSN: si applicano altri contratti, con importi diversi."}`,
      href: `/stipendi/${career.slug}`,
    };
  }

  return { paragraphs: [sentences.join(" ")], salaryNote };
}
