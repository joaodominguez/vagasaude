import type { Metadata } from "next";
import { CalendarDays, ExternalLink, Info } from "lucide-react";
import Link from "@/components/site-link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import {
  DGAEP_URL,
  STATUS_LABEL,
  buildGrevesView,
  dayLabel,
  isLongNotice,
  periodLabel,
  readGreves,
  scopeLabel,
  strikeDays,
  unionName,
  weekdayLabel,
  type Greve,
  type GreveStatus,
} from "@/lib/greves";
import { SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 1800;

/** Data de hoje em Lisboa (AAAA-MM-DD). */
function todayLisbon() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
}

export async function generateMetadata(): Promise<Metadata> {
  const today = todayLisbon();
  const year = Number(today.slice(0, 4));
  const view = buildGrevesView(await readGreves(), today);
  const next = view.upcoming.find((g) => !isLongNotice(g));
  const title = `Greves na saúde ${year}: médicos, enfermeiros e técnicos`;
  const base =
    "Calendário dos pré-avisos de greve de médicos, enfermeiros, técnicos e outros profissionais de saúde entregues à DGAEP, com desconvocações e suspensões, atualizado todos os dias.";
  const description = next?.start ? `Próxima greve na saúde: ${dayLabel(next.start, year)} (${next.entity}). ${base}` : base;
  return {
    title,
    description,
    alternates: { canonical: "/greves" },
    openGraph: { title, description, url: "/greves", type: "website", siteName: SITE_NAME, locale: "pt_PT" },
  };
}

/** Pré-avisos iguais (mesma entidade, âmbito e estado) num só cartão: a FENPROF entrega um por dia. */
type Group = { key: string; status: GreveStatus; entity: string; scope: string; items: Greve[] };

function groupGreves(greves: Greve[]): Group[] {
  const map = new Map<string, Group>();
  for (const greve of greves) {
    const key = `${greve.status}|${greve.entity}|${greve.scope}`;
    const group = map.get(key) ?? { key, status: greve.status, entity: greve.entity, scope: greve.scope, items: [] };
    group.items.push(greve);
    map.set(key, group);
  }
  return [...map.values()];
}

function jobsLink(scope: string): { href: string; label: string } {
  if (/enfermag|enfermeir/i.test(scope)) return { href: "/vagas/enfermagem", label: "Vagas de enfermagem" };
  if (/m[ée]dic/i.test(scope)) return { href: "/vagas/medicina", label: "Vagas para médicos" };
  if (/diagn[óo]stico e terap|t[ée]cnic[oa]s? (superiores )?de sa[úu]de/i.test(scope)) {
    return { href: "/vagas/tecnico-de-saude", label: "Vagas para técnicos de saúde" };
  }
  return { href: "/vagas", label: "Vagas na saúde" };
}

const STATUS_CLASS: Record<GreveStatus, string> = {
  "pre-aviso": "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
  confirmada: "bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200",
  "a decorrer": "bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200",
  desconvocada: "border border-border bg-surface text-muted line-through",
  suspensa: "border border-border bg-surface text-muted line-through",
  decorreu: "border border-border bg-surface text-muted",
};

function StatusBadge({ status }: { status: GreveStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function GroupCard({ group, year }: { group: Group; year: number }) {
  const { kind, who } = scopeLabel(group.scope);
  const unions = group.entity.split(/\s*,\s*/).filter(Boolean);
  const names = unions.map((u) => unionName(u)).filter(Boolean);
  const ranges = group.items.flatMap((g) => g.ranges).sort((a, b) => a[0].localeCompare(b[0]));
  const first = group.items[0];
  const when =
    group.items.length > 1
      ? periodLabel({ ranges, start: ranges[0]?.[0] ?? null, openEnded: false }, year)
      : periodLabel(first, year);
  const notes = [...new Set(group.items.map((g) => g.note).filter(Boolean))];
  const jobs = jobsLink(group.scope);
  const singleDay = ranges.length === 1 && ranges[0][0] === ranges[0][1] && !first.openEnded;
  return (
    <article className="content-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={group.status} />
        {kind && <span className="text-xs font-semibold uppercase tracking-wider text-muted">{kind}</span>}
      </div>
      <h3 className="mt-3 text-lg font-extrabold leading-7">
        {group.entity}
        {names.length > 0 && <span className="block text-sm font-semibold text-muted">{names.join(" · ")}</span>}
      </h3>
      <dl className="mt-3 grid gap-x-3 gap-y-1 text-sm leading-6 sm:grid-cols-[5rem_minmax(0,1fr)]">
        <dt className="font-bold text-muted">Quando</dt>
        <dd>
          {when}
          {singleDay && <span className="text-muted"> ({weekdayLabel(ranges[0][0])})</span>}
        </dd>
        <dt className="font-bold text-muted">Quem</dt>
        <dd>{who}</dd>
        {notes.length > 0 && (
          <>
            <dt className="font-bold text-muted">Nota</dt>
            <dd>{notes.join("; ")}</dd>
          </>
        )}
      </dl>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
        <a className="inline-flex items-center gap-1 text-primary hover:underline" href={DGAEP_URL} rel="noopener" target="_blank">
          Pré-aviso na DGAEP <ExternalLink size={14} aria-hidden="true" />
        </a>
        <Link className="text-primary hover:underline" href={jobs.href}>
          {jobs.label}
        </Link>
      </div>
    </article>
  );
}

function Section({
  id,
  title,
  intro,
  groups,
  year,
}: {
  id: string;
  title: string;
  intro?: string;
  groups: Group[];
  year: number;
}) {
  if (groups.length === 0) return null;
  return (
    <section id={id} className="mt-10 scroll-mt-24">
      <h2 className="text-2xl font-extrabold tracking-[-0.03em]">{title}</h2>
      {intro && <p className="mt-1 text-sm leading-6 text-muted">{intro}</p>}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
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
  const date = new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", day: "numeric", month: "long", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" }).format(d);
  return `${date}, às ${time}`;
}

export default async function GrevesPage() {
  const today = todayLisbon();
  const year = Number(today.slice(0, 4));
  const view = buildGrevesView(await readGreves(), today);
  // Os avisos de cobertura (> 31 dias) não contam como «dias com greve»: aparecem à parte.
  const shortUpcoming = view.upcoming.filter((g) => !isLongNotice(g));
  const longUpcoming = view.upcoming.length - shortUpcoming.length;
  const days = strikeDays(shortUpcoming, today);
  const next = shortUpcoming[0];
  const updated = updatedLabel(view.updatedAt);

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={[{ label: "Início", href: "/" }, { label: "Greves" }]} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Greves de médicos, enfermeiros e na saúde em {year}
            </h1>
            <p className="mt-2 text-sm font-semibold text-primary">
              {days.length > 0
                ? `${days.length} ${days.length === 1 ? "dia" : "dias"} com greve marcada nas próximas 8 semanas`
                : "Sem dias de greve marcados na saúde nas próximas 8 semanas"}
              {next?.start && (
                <span className="text-muted">
                  {" "}
                  · próxima: {weekdayLabel(next.start)}, {dayLabel(next.start, year)} ({next.entity})
                </span>
              )}
              {longUpcoming > 0 && (
                <span className="text-muted">
                  {" "}
                  · {longUpcoming === 1 ? "1 pré-aviso" : `${longUpcoming} pré-avisos`} de longa duração (ver abaixo)
                </span>
              )}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Calendário dos pré-avisos de greve que abrangem médicos, enfermeiros, técnicos superiores de
              diagnóstico e terapêutica e outros trabalhadores da saúde, entregues pelos sindicatos à DGAEP, a direção-geral do Governo que recebe os
              avisos prévios de greve na Administração Pública. Inclui as greves gerais. Um pré-aviso não quer dizer
              que a greve vá acontecer: muitas acabam desconvocadas depois de negociação.
            </p>
            {updated && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                <CalendarDays size={14} aria-hidden="true" /> Atualizado a {updated} · fonte: DGAEP
              </p>
            )}
          </div>
        </section>

        <div className="page-container pb-12">
          {view.upcoming.length === 0 && view.ongoing.length === 0 && (
            <div className="content-card mt-10 px-6 py-12 text-center">
              <h2 className="text-xl font-extrabold">Não há greves marcadas na saúde</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                Verificamos a lista oficial da DGAEP várias vezes por dia. Quando for entregue um pré-aviso, aparece aqui.
              </p>
            </div>
          )}
          <Section id="proximas" title="Próximas greves" groups={groupGreves(view.upcoming)} year={year} />
          <Section
            id="a-decorrer"
            title="Greves a decorrer"
            intro="Pré-avisos que já começaram e ainda não terminaram, incluindo greves por tempo indeterminado."
            groups={groupGreves(view.ongoing)}
            year={year}
          />
          <Section
            id="desconvocadas"
            title="Desconvocadas ou suspensas"
            intro="Desconvocada: a DGAEP indica que o pré-aviso foi retirado. Suspensa: o pré-aviso desapareceu da lista oficial antes da data de início."
            groups={groupGreves(view.cancelled)}
            year={year}
          />
          <Section id="recentes" title="Nos últimos 30 dias" groups={groupGreves(view.recent)} year={year} />

          <section id="sobre-os-dados" className="content-card mt-12 p-6">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              <Info size={18} aria-hidden="true" /> Sobre os dados
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-7 text-muted">
              <p>
                Os pré-avisos são recolhidos automaticamente da{" "}
                <a className="font-semibold text-primary hover:underline" href={DGAEP_URL} rel="noopener" target="_blank">
                  lista de greves comunicadas da DGAEP
                </a>
                , o portal oficial do Governo, várias vezes por dia.
              </p>
              <p>
                Um pré-aviso não é uma greve confirmada: a maioria resulta em negociação. Quando a DGAEP indica que o
                pré-aviso foi retirado, a greve aparece como <strong>desconvocada</strong>. Quando uma greve desaparece
                da listagem oficial antes da data de início, é marcada automaticamente como <strong>suspensa</strong>.
              </p>
              <p>
                Só aparecem os pré-avisos comunicados à DGAEP, que abrangem a Administração Pública, incluindo o SNS.
                Greves em hospitais privados ou do setor social podem não constar desta lista.
              </p>
              <p>
                As datas e o âmbito são os do texto publicado pela DGAEP. Os serviços mínimos, quando existem, são
                definidos e publicados pela DGAEP até 48 horas antes do início da greve. Esta página serve para
                informação e pode conter erros: confirma sempre junto do sindicato e da tua instituição.
              </p>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
