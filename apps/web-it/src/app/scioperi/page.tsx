import type { Metadata } from "next";
import { CalendarDays, ExternalLink, Info } from "lucide-react";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import {
  CRUSCOTTO_URL,
  KIND_LABEL,
  STATUS_LABEL,
  STRIKE_SECTOR,
  buildStrikesView,
  dayLabel,
  groupStrikes,
  periodLabel,
  readStrikes,
  strikeDays,
  weekdayLabel,
  type StrikeGroup,
  type StrikeStatus,
} from "@/lib/scioperi";
import { SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 1800;

/** Testi per settore: la pagina è la stessa su OfferteScuola (scuola) e OfferteSanità (sanità). */
const TEXT = {
  scuola: {
    title: (y: number) => `Scioperi scuola ${y}: calendario per docenti e ATA`,
    h1: (y: number) => `Scioperi della scuola nel ${y}`,
    who: "docenti, personale ATA, educatori e dirigenti scolastici",
    base: "Calendario degli scioperi nazionali proclamati nella scuola (comparto Istruzione e Ricerca) e degli scioperi generali, dal Cruscotto ufficiale della Funzione Pubblica, aggiornato ogni giorno.",
    none: "Nessuno sciopero proclamato nella scuola per le prossime settimane",
    emptyTitle: "Non ci sono scioperi proclamati nella scuola",
    sectorNote:
      "Sono inclusi gli scioperi del comparto Istruzione e Ricerca che riguardano il personale della scuola (non quelli solo di università ed enti di ricerca) e gli scioperi generali e plurisettoriali che coinvolgono anche la scuola.",
    jobs: [
      { href: "/offerte/docente-scuola-secondaria", label: "Offerte per docenti" },
      { href: "/offerte/personale-ata", label: "Offerte per personale ATA" },
    ],
  },
  sanita: {
    title: (y: number) => `Scioperi sanità ${y}: calendario per medici e infermieri`,
    h1: (y: number) => `Scioperi nella sanità nel ${y}`,
    who: "medici, infermieri, OSS e tutto il personale del Servizio sanitario nazionale",
    base: "Calendario degli scioperi nazionali proclamati nella sanità pubblica (comparto Sanità) e degli scioperi generali, dal Cruscotto ufficiale della Funzione Pubblica, aggiornato ogni giorno.",
    none: "Nessuno sciopero proclamato nella sanità pubblica per le prossime settimane",
    emptyTitle: "Non ci sono scioperi proclamati nella sanità pubblica",
    sectorNote:
      "Sono inclusi gli scioperi del comparto Sanità (Servizio sanitario nazionale) e gli scioperi generali e plurisettoriali che lo coinvolgono. Le strutture private non sono nel Cruscotto.",
    jobs: [
      { href: "/offerte/infermieristica", label: "Offerte per infermieri" },
      { href: "/offerte/medicina", label: "Offerte per medici" },
    ],
  },
}[STRIKE_SECTOR];

/** Data di oggi a Roma (AAAA-MM-GG). */
function todayRome() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
}

export async function generateMetadata(): Promise<Metadata> {
  const today = todayRome();
  const year = Number(today.slice(0, 4));
  const view = buildStrikesView(await readStrikes(), today);
  const next = view.upcoming[0];
  const title = TEXT.title(year);
  const description = next?.start
    ? `Prossimo sciopero: ${weekdayLabel(next.start)} ${dayLabel(next.start, year)} (${next.entity}). ${TEXT.base}`
    : TEXT.base;
  return {
    title,
    description,
    alternates: { canonical: "/scioperi" },
    openGraph: { title, description, url: "/scioperi", type: "website", siteName: SITE_NAME, locale: "it_IT" },
  };
}

const STATUS_CLASS: Record<StrikeStatus, string> = {
  "pre-aviso": "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
  confirmada: "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200",
  "a decorrer": "bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200",
  desconvocada: "border border-border bg-surface text-muted line-through",
  suspensa: "border border-border bg-surface text-muted line-through",
  decorreu: "border border-border bg-surface text-muted",
};

function StatusBadge({ status }: { status: StrikeStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

/** «Tutto Il Personale» → «Tutto il personale»; elenchi lunghissimi (scioperi generali) accorciati: il dettaglio è sul Cruscotto. */
function shortScope(text: string, max = 160) {
  const t = text.replace(/Tutto Il Personale/g, "Tutto il personale").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(","), cut.lastIndexOf(" "))).replace(/[,;\s]+$/, "")}…`;
}

function GroupCard({ group, year }: { group: StrikeGroup; year: number }) {
  const kinds = [...new Set(group.items.map((s) => KIND_LABEL[s.kind ?? ""]).filter(Boolean))];
  const single = group.days.length === 1;
  const n = group.items.length;
  return (
    <article className="content-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={group.status} />
        {kinds.map((k) => (
          <span key={k} className="text-xs font-semibold uppercase tracking-wider text-muted">
            {k}
          </span>
        ))}
      </div>
      <h3 className="mt-3 text-lg font-extrabold leading-7">
        {single ? `${weekdayLabel(group.days[0])} ${dayLabel(group.days[0], year)}` : periodLabel(group.days, year)}
        {n > 1 && <span className="block text-sm font-semibold text-muted">{n} proclamazioni</span>}
      </h3>
      <ul className="mt-3 space-y-3">
        {group.items.map((s) => (
          <li key={s.id} className="text-sm leading-6">
            <p className="font-bold">{s.entity}</p>
            <p className="text-muted">{shortScope(s.scope || s.period)}</p>
            {(s.partialDay || s.note) && (
              <p className="text-muted">
                {s.partialDay && "Solo per parte della giornata (orari nel dettaglio). "}
                {s.note}
              </p>
            )}
            {s.url && (
              <a
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                href={s.url}
                rel="noopener"
                target="_blank"
              >
                Dettaglio sul Cruscotto <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}

function Section({ id, title, intro, groups, year }: { id: string; title: string; intro?: string; groups: StrikeGroup[]; year: number }) {
  if (groups.length === 0) return null;
  return (
    <section id={id} className="mt-10 scroll-mt-24">
      <h2 className="text-2xl font-extrabold tracking-[-0.03em]">{title}</h2>
      {intro && <p className="mt-1 text-sm leading-6 text-muted">{intro}</p>}
      <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
        {groups.map((group) => (
          <GroupCard key={group.key} group={group} year={year} />
        ))}
      </div>
    </section>
  );
}

function updatedLabel(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", day: "numeric", month: "long", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }).format(d);
  return `${date}, ore ${time}`;
}

export default async function ScioperiPage() {
  const today = todayRome();
  const year = Number(today.slice(0, 4));
  const view = buildStrikesView(await readStrikes(), today);
  const days = strikeDays(view.upcoming, today);
  const next = view.upcoming[0];
  const updated = updatedLabel(view.updatedAt);

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Scioperi" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">{TEXT.h1(year)}</h1>
            <p className="mt-2 text-sm font-semibold text-primary">
              {days.length > 0
                ? `${days.length} ${days.length === 1 ? "giorno" : "giorni"} di sciopero nelle prossime 8 settimane`
                : TEXT.none}
              {next?.start && (
                <span className="text-muted">
                  {" "}
                  · prossimo: {weekdayLabel(next.start)} {dayLabel(next.start, year)} ({next.entity})
                </span>
              )}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Calendario degli scioperi nazionali che riguardano {TEXT.who}, come pubblicati dal Cruscotto degli
              scioperi del Dipartimento della Funzione Pubblica, il portale ufficiale dove le amministrazioni comunicano
              gli scioperi del pubblico impiego. Sono inclusi gli scioperi generali. Gli scioperi locali e regionali non
              sono nel Cruscotto.
            </p>
            {updated && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                <CalendarDays size={14} aria-hidden="true" /> Aggiornato il {updated} · fonte: Funzione Pubblica
              </p>
            )}
          </div>
        </section>

        <div className="page-container pb-12">
          {view.upcoming.length === 0 && view.ongoing.length === 0 && (
            <div className="content-card mt-10 px-6 py-12 text-center">
              <h2 className="text-xl font-extrabold">{TEXT.emptyTitle}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                Controlliamo il Cruscotto ufficiale più volte al giorno. Quando viene proclamato uno sciopero, compare qui.
              </p>
            </div>
          )}
          <Section id="prossimi" title="Prossimi scioperi" groups={groupStrikes(view.upcoming)} year={year} />
          <Section id="in-corso" title="Scioperi in corso" groups={groupStrikes(view.ongoing)} year={year} />
          <Section
            id="revocati"
            title="Revocati"
            intro="Revocato: il Cruscotto indica che lo sciopero è stato revocato. Non più in elenco: lo sciopero è sparito dal Cruscotto prima della data."
            groups={groupStrikes(view.cancelled)}
            year={year}
          />
          <Section id="recenti" title="Negli ultimi 30 giorni" groups={groupStrikes(view.recent)} year={year} />

          <div className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            {TEXT.jobs.map((j) => (
              <Link key={j.href} className="text-primary hover:underline" href={j.href}>
                {j.label}
              </Link>
            ))}
            <Link className="text-primary hover:underline" href="/offerte">
              Tutte le offerte
            </Link>
          </div>

          <section id="sui-dati" className="content-card mt-8 p-6">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              <Info size={18} aria-hidden="true" /> Sui dati
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-7 text-muted">
              <p>
                Gli scioperi sono raccolti automaticamente, più volte al giorno, dal{" "}
                <a className="font-semibold text-primary hover:underline" href={CRUSCOTTO_URL} rel="noopener" target="_blank">
                  Cruscotto degli scioperi nel pubblico impiego
                </a>{" "}
                del Dipartimento della Funzione Pubblica. {TEXT.sectorNote}
              </p>
              <p>
                Uno sciopero proclamato può essere revocato o differito: quando il Cruscotto lo indica, lo mostriamo come{" "}
                <strong>revocato</strong>. Le date, le sigle sindacali e il personale coinvolto sono quelli pubblicati dal
                Cruscotto; nel dettaglio di ogni sciopero trovi anche le prestazioni minime garantite.
              </p>
              <p>
                Questa pagina ha solo scopo informativo e può contenere errori: per sapere se il tuo servizio è
                coinvolto, verifica sempre con il sindacato e con la tua amministrazione.
              </p>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
