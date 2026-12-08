import Link from "@/components/site-link";
import { Bell } from "lucide-react";
import { AlertForm } from "@/components/alert-form";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JobCard } from "@/components/job-card";
import { ConcorsiList } from "@/components/concorsi-list";
import { JOB_TYPE_LABEL } from "@/lib/job-type";
import type { Job } from "@/lib/jobs";
import {
  CONCORSI_LIST_CAP,
  buildConcorsiFaq,
  buildConcorsiHeading,
  buildConcorsiItemListJsonLd,
  currentYear,
  filterConcorsi,
  listEligibleConcorsi,
  concorsiDistricts,
  concorsiPath,
  concorsiProfessions,
  professionLower,
  type ConcorsoItem,
} from "@/lib/concorsi";
import { inRegione } from "@/lib/it-locative";
import {
  EXPIRING_LONG_DAYS,
  EXPIRING_PATH,
  TYPE_MIN_INDEXABLE,
  TYPE_PAGES,
  expiringItems,
  expiringProfessionPath,
  expiringProfessions,
  firstDeadlineText,
  hubForProfession,
  itemsOfType,
  plural,
  topDistrictsText,
  topEmployersText,
  typeBreakdownText,
  typePagePath,
} from "@/lib/concorsi-hubs";

/**
 * Hub /concorsi e sotto-landing /concorsi/<professione>[/<regione>].
 * `all` = tutti i bandi aperti; qui si filtra per professione/regione.
 */
export function ConcorsiView({
  all,
  profession,
  district,
}: {
  all: ConcorsoItem[];
  profession: string | null;
  district: string | null;
}) {
  const items = filterConcorsi(all, profession, district);
  const shown = items.slice(0, CONCORSI_LIST_CAP);
  const heading = buildConcorsiHeading(profession, district);
  const path = concorsiPath(profession, district);
  const faq = buildConcorsiFaq(items, profession, district);
  const eligible = new Set(listEligibleConcorsi(all).map((ref) => ref.path));
  const year = currentYear();

  const crumbs: BreadcrumbItem[] = [{ label: "Home", href: "/" }];
  if (profession) {
    crumbs.push({ label: "Concorsi", href: "/concorsi" });
    if (district) {
      crumbs.push({ label: profession, href: concorsiPath(profession) });
      crumbs.push({ label: district });
    } else {
      crumbs.push({ label: profession });
    }
  } else {
    crumbs.push({ label: "Concorsi" });
  }

  const typeCounts = new Map<string, number>();
  for (const { type } of items) typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);

  // Link interni: professioni (hub) o regioni con landing propria (sotto-landing di professione).
  const professionLinks = !profession
    ? concorsiProfessions(all)
        .filter(([name]) => eligible.has(concorsiPath(name)))
        .map(([name, count]) => ({ label: name, count, href: concorsiPath(name) }))
    : [];
  const districtLinks = profession && !district
    ? concorsiDistricts(items)
        .filter(([name]) => eligible.has(concorsiPath(profession, name)))
        .map(([name, count]) => ({ label: name, count, href: concorsiPath(profession, name) }))
    : [];
  const siblingProfessions = profession
    ? concorsiProfessions(all)
        .filter(([name]) => name !== profession && eligible.has(concorsiPath(name)))
        .map(([name, count]) => ({ label: name, count, href: concorsiPath(name) }))
    : [];

  const listItems = shown.map(({ job, type }: { job: Job; type: string }) => ({
    key: job.slug,
    profession: job.profession,
    district: job.district,
    type,
    typeLabel: JOB_TYPE_LABEL[type as keyof typeof JOB_TYPE_LABEL],
    node: <JobCard job={job} />,
  }));

  const what = profession ? `di ${professionLower(profession)}` : "del settore sanitario";
  const where = district ? ` ${inRegione(district)}` : " in Italia";
  const typeSummary = [...typeCounts.entries()]
    .map(([type, n]) => `${n} ${JOB_TYPE_LABEL[type as keyof typeof JOB_TYPE_LABEL].toLowerCase()}`)
    .join(", ");

  const soon = expiringItems(items, EXPIRING_LONG_DAYS);
  const hub = hubForProfession(profession);
  const expiringPage = profession
    ? expiringProfessions(all).some(([name]) => name === profession)
    : soon.length > 0;
  const extraLinks = [
    ...(!profession || profession === "Medicina" ? [{ label: "Zone carenti medici di famiglia e pediatri", href: "/zone-carenti" }] : []),
    ...(!profession && !district
      ? [
          { label: "Calendario concorsi", href: "/concorsi/calendario" },
          { label: "Calcolo punteggio titoli", href: "/strumenti/calcolo-punteggio-concorso" },
        ]
      : []),
    ...(hub && !district ? [{ label: `${hub.h1Lead} ${year}`, href: hub.path }] : []),
    ...(expiringPage
      ? [{ label: "In scadenza", href: profession ? expiringProfessionPath(profession) : EXPIRING_PATH }]
      : []),
    ...(profession
      ? []
      : TYPE_PAGES.filter((page) => itemsOfType(all, page.type).length >= TYPE_MIN_INDEXABLE).map((page) => ({
          label: page.h1.replace(" nella sanità", ""),
          href: typePagePath(page.slug),
        }))),
  ];
  // Paragrafo con i numeri reali dell'elenco (contesto della pagina, non testo fisso).
  const dataNote =
    profession && items.length > 0
      ? `Su Offerte Sanità ${items.length === 1 ? "è aperto 1 bando" : `sono aperti ${items.length} bandi`} per ${professionLower(profession)}${district ? ` ${inRegione(district)}` : ""}: ${typeBreakdownText(items)}. ${district ? `Gli enti con più bandi sono ${topEmployersText(items)}.` : `Le regioni con più bandi sono ${topDistrictsText(items)}; gli enti più presenti ${topEmployersText(items)}.`}${soon.length > 0 ? ` ${plural(soon.length, "scade", "scadono")} entro ${EXPIRING_LONG_DAYS} giorni. ${firstDeadlineText(items)}` : ""}`
      : "";
  const jsonLd = buildConcorsiItemListJsonLd(`${heading} ${year}`, path, items);

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs items={crumbs} />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              {heading} {year}
            </h1>
            <p className="mt-2 text-sm font-semibold text-primary">
              {items.length} {items.length === 1 ? "bando aperto" : "bandi aperti"}
              {typeSummary && <span className="text-muted"> · {typeSummary}</span>}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              Concorsi pubblici, avvisi a tempo determinato, graduatorie e mobilità {what}
              {where}, raccolti dai siti ufficiali di aziende sanitarie ed enti pubblici.
              Ogni scheda rimanda alla fonte ufficiale, dove si trovano il bando, i
              requisiti e la scadenza per presentare domanda.
            </p>

            {dataNote && (
              <p className="mt-3 max-w-3xl text-sm leading-7 text-muted sm:text-base">{dataNote}</p>
            )}

            {[
              { title: "Per professione", links: professionLinks },
              { title: `Concorsi ${what} per regione`, links: districtLinks },
              { title: "Altre professioni", links: siblingProfessions },
              { title: "Scadenze, tipi di bando e guide", links: extraLinks.map((l) => ({ ...l, count: undefined as number | undefined })) },
            ].map(
              (group) =>
                group.links.length > 0 && (
                  <nav key={group.title} className="mt-5" aria-label={group.title}>
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                      {group.title}
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-2 text-sm">
                      {group.links.map((link) => (
                        <Link prefetch={false} key={link.href} href={link.href} className="filter-chip">
                          {link.label}
                          {link.count !== undefined ? ` (${link.count})` : ""}
                        </Link>
                      ))}
                    </div>
                  </nav>
                ),
            )}
          </div>
        </section>

        <div className="page-container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="min-w-0">
            {listItems.length > 0 ? (
              <>
                <ConcorsiList
                  items={listItems}
                  showProfessionFilter={!profession}
                />
                {items.length > shown.length && (
                  <p className="mt-4 text-sm text-muted">
                    Mostriamo i {shown.length} bandi più recenti su{" "}
                    {items.length}. Usa i link per professione e regione per vedere gli altri.
                  </p>
                )}
              </>
            ) : (
              <div className="content-card px-6 py-14 text-center">
                <h2 className="text-xl font-extrabold">
                  Al momento non ci sono bandi aperti
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
                  Crea un avviso e ti scriviamo quando verrà pubblicato un concorso o un avviso pubblico.
                </p>
                <Link className="button button-primary mt-6 inline-flex" href="/avvisi">
                  Crea avviso
                </Link>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            <div className="alert-card">
              <h2 className="flex items-center gap-2 font-extrabold">
                <Bell size={18} /> Avvisi sui concorsi
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-muted">
                Ricevi i nuovi bandi {what}
                {district ? ` ${inRegione(district)}` : ""} via email.
              </p>
              <div className="mt-4">
                <AlertForm
                  compact
                  defaultDistrict={district ?? ""}
                  defaultProfession={profession ?? ""}
                  defaultSector="Pubblico"
                />
              </div>
            </div>
            <div className="content-card p-5 text-sm leading-6 text-muted">
              <h2 className="font-extrabold text-foreground">Prima di candidarti</h2>
              <p className="mt-2">
                Controlla sempre il bando ufficiale: lì sono indicati i requisiti, le
                eventuali tasse e la scadenza per presentare domanda, che varia da bando a bando.
              </p>
            </div>
          </aside>
        </div>

        <section className="border-t border-border bg-surface">
          <div className="page-container py-10">
            <h2 className="text-xl font-extrabold">Domande frequenti</h2>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              {faq.map((item) => (
                <div key={item.q}>
                  <h3 className="font-bold">{item.q}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}
