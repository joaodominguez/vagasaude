import type { Metadata } from "next";
import { CalendarDays, ExternalLink, Info } from "lucide-react";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import {
  REGION_PATH,
  SOURCES,
  STATUS_LABEL,
  STRIKE_SECTOR,
  buildStrikesView,
  dayLabel,
  groupStrikes,
  periodLabel,
  readStrikes,
  strikeDays,
  weekdayLabel,
  type Strike,
  type StrikeGroup,
  type StrikeStatus,
} from "@/lib/huelgas";
import { SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 1800;

/** Textos por sector: la página es la misma en VacantesSalud (sanidad) y VacantesEducación (educación). */
const TEXT = {
  sanidad: {
    title: (y: number) => `Huelgas en sanidad ${y}: calendario para médicos y enfermeras`,
    h1: (y: number) => `Huelgas en sanidad en ${y}`,
    who: "médicos, enfermeras, TCAE y el resto del personal sanitario",
    base: "Calendario de huelgas en la sanidad pública y huelgas generales en España, con los servicios mínimos publicados en los boletines oficiales. Actualizado cada día.",
    none: "Ninguna huelga en sanidad con servicios mínimos publicados para las próximas semanas",
    emptyTitle: "No hay huelgas en sanidad con servicios mínimos publicados",
    jobs: [
      { href: "/empleo/enfermeria", label: "Empleo de enfermería" },
      { href: "/empleo/medicina", label: "Empleo de medicina" },
      { href: "/empleo/tcae", label: "Empleo de TCAE" },
    ],
  },
  educacion: {
    title: (y: number) => `Huelgas en educación ${y}: calendario para docentes`,
    h1: (y: number) => `Huelgas en educación en ${y}`,
    who: "docentes, maestros, profesorado de secundaria y el resto del personal de los centros educativos",
    base: "Calendario de huelgas en la enseñanza pública y huelgas generales en España, con los servicios mínimos publicados en los boletines oficiales. Actualizado cada día.",
    none: "Ninguna huelga en educación con servicios mínimos publicados para las próximas semanas",
    emptyTitle: "No hay huelgas en educación con servicios mínimos publicados",
    jobs: [
      { href: "/empleo/maestro-de-primaria", label: "Empleo de maestro de primaria" },
      { href: "/empleo/profesor-de-secundaria-y-bachillerato", label: "Empleo de profesor de secundaria" },
    ],
  },
}[STRIKE_SECTOR];

/** Fecha de hoy en Madrid (AAAA-MM-DD). */
function todayMadrid() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
}

function whereLabel(s: Pick<Strike, "region">) {
  return s.region === "Estado" ? "toda España" : s.region;
}

export async function generateMetadata(): Promise<Metadata> {
  const today = todayMadrid();
  const year = Number(today.slice(0, 4));
  const view = buildStrikesView(await readStrikes(), today);
  const next = view.upcoming[0] ?? view.ongoing[0];
  const title = TEXT.title(year);
  const description = next?.start
    ? `${view.upcoming[0] ? "Próxima huelga" : "Huelga en curso"}: ${weekdayLabel(next.start)} ${dayLabel(next.start, year)} (${whereLabel(next)}). ${TEXT.base}`
    : TEXT.base;
  return {
    title,
    description,
    alternates: { canonical: "/huelgas" },
    openGraph: { title, description, url: "/huelgas", type: "website", siteName: SITE_NAME, locale: "es_ES" },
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

/** Títulos oficiales larguísimos: se recortan en una palabra; el texto completo está en el boletín. */
function shortText(text: string, max = 220) {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;\s]+$/, "")}…`;
}

function GroupCard({ group, year }: { group: StrikeGroup; year: number }) {
  const single = group.days.length === 1;
  const n = group.items.length;
  const general = group.items.some((s) => s.sectors.includes("general"));
  const open = group.items.some((s) => s.openEnded);
  const regionPath = REGION_PATH[group.region];
  return (
    <article className="content-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={group.status} />
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">{whereLabel(group)}</span>
        {general && <span className="text-xs font-semibold uppercase tracking-wider text-muted">Huelga general</span>}
      </div>
      <h3 className="mt-3 text-lg font-extrabold leading-7">
        {open
          ? `Indefinida desde el ${weekdayLabel(group.days[0])} ${dayLabel(group.days[0], year)}`
          : single
            ? `${weekdayLabel(group.days[0])} ${dayLabel(group.days[0], year)}`
            : periodLabel(group.days, year)}
        {n > 1 && <span className="block text-sm font-semibold text-muted">{n} resoluciones de servicios mínimos</span>}
      </h3>
      <ul className="mt-3 space-y-3">
        {group.items.map((s) => (
          <li key={s.id} className="text-sm leading-6">
            {s.entity !== "—" && <p className="font-bold">Convoca: {s.entity}</p>}
            <p className="text-muted">{shortText(s.period)}</p>
            {s.url && (
              <a
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                href={s.url}
                rel="noopener"
                target="_blank"
              >
                Ver en {s.source ?? "el boletín oficial"} <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
          </li>
        ))}
      </ul>
      {regionPath && (
        <Link className="mt-3 inline-block text-sm font-semibold text-primary hover:underline" href={regionPath}>
          Ofertas de empleo en {group.region}
        </Link>
      )}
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
  const date = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(d);
  return `${date}, a las ${time}`;
}

export default async function HuelgasPage() {
  const today = todayMadrid();
  const year = Number(today.slice(0, 4));
  const view = buildStrikesView(await readStrikes(), today);
  const days = strikeDays(view.upcoming, today);
  const next = view.upcoming[0];
  const updated = updatedLabel(view.updatedAt);

  const ongoingCount = groupStrikes(view.ongoing).length; // cartões, não resoluções
  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Huelgas" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">{TEXT.h1(year)}</h1>
            <p className="mt-2 text-sm font-semibold text-primary">
              {ongoingCount > 0 && `${ongoingCount === 1 ? "1 huelga en curso" : `${ongoingCount} huelgas en curso`}`}
              {ongoingCount > 0 && days.length > 0 && " · "}
              {days.length > 0
                ? `${days.length} ${days.length === 1 ? "día" : "días"} de huelga en las próximas 8 semanas`
                : ongoingCount === 0 && TEXT.none}
              {next?.start && (
                <span className="text-muted">
                  {" "}
                  · próxima: {weekdayLabel(next.start)} {dayLabel(next.start, year)} ({whereLabel(next)})
                </span>
              )}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Calendario de las huelgas que afectan a {TEXT.who}, a partir de las resoluciones de servicios mínimos que
              publican los boletines oficiales. Incluye las huelgas generales. En España no hay un registro único de huelgas:
              cuando una huelga afecta a un servicio esencial, la autoridad fija y publica los servicios mínimos, y esa
              publicación es la que recogemos.
            </p>
            {updated && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                <CalendarDays size={14} aria-hidden="true" /> Actualizado el {updated} · fuentes: BOE y boletines de {SOURCES.length - 1} comunidades autónomas
              </p>
            )}
          </div>
        </section>

        <div className="page-container pb-12">
          {view.upcoming.length === 0 && view.ongoing.length === 0 && (
            <div className="content-card mt-10 px-6 py-12 text-center">
              <h2 className="text-xl font-extrabold">{TEXT.emptyTitle}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                Revisamos los boletines oficiales varias veces al día. Cuando se publiquen servicios mínimos para una huelga, aparecerá aquí.
              </p>
            </div>
          )}
          <Section id="en-curso" title="Huelgas en curso" groups={groupStrikes(view.ongoing)} year={year} />
          <Section id="proximas" title="Próximas huelgas" groups={groupStrikes(view.upcoming)} year={year} />
          <Section id="desconvocadas" title="Desconvocadas" groups={groupStrikes(view.cancelled)} year={year} />
          <Section id="recientes" title="En los últimos 30 días" groups={groupStrikes(view.recent)} year={year} />

          <div className="mt-10 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            {TEXT.jobs.map((j) => (
              <Link key={j.href} className="text-primary hover:underline" href={j.href}>
                {j.label}
              </Link>
            ))}
            <Link className="text-primary hover:underline" href="/empleo">
              Todas las ofertas
            </Link>
          </div>

          <section id="sobre-los-datos" className="content-card mt-8 p-6">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              <Info size={18} aria-hidden="true" /> Sobre los datos
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-7 text-muted">
              <p>
                Recogemos automáticamente, varias veces al día, las resoluciones y órdenes de servicios mínimos publicadas en:{" "}
                {SOURCES.map((s, i) => (
                  <span key={`${s.name}-${s.region}`}>
                    <a className="font-semibold text-primary hover:underline" href={s.url} rel="noopener" target="_blank">
                      {s.name}
                    </a>{" "}
                    ({s.region}){i < SOURCES.length - 1 ? ", " : "."}
                  </span>
                ))}{" "}
                Cataluña, Illes Balears, Castilla-La Mancha, Región de Murcia y La Rioja no permiten leer sus boletines de forma
                automática; de esas comunidades sólo aparecen las huelgas generales y estatales (BOE).
              </p>
              <p>
                Una huelga sólo aparece aquí cuando sus servicios mínimos se han publicado; algunas convocatorias se anuncian
                antes, o se desconvocan después, sin que el boletín lo refleje. Las fechas y los convocantes son los que figuran
                en la publicación oficial, que puedes consultar en el enlace de cada huelga.
              </p>
              <p>
                Esta página es sólo informativa y puede contener errores: para saber si tu centro está afectado, consulta
                siempre con el sindicato convocante y con tu centro o tu administración.
              </p>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
