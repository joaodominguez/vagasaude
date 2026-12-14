import Link from "@/components/site-link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { NetSalarySimulator } from "@/components/net-salary-simulator";
import { BRAP_2026, BRAP_2027, career2027, RAISE_2027_MIN, SALARY_2027_CHECKED_AT } from "@/lib/salary-2027";
import type { getPrivateSalaryData } from "@/lib/salary-observatory";
import {
  careerEntry,
  careerRange,
  formatEur,
  formatSourceDate,
  netMonthly,
  SALARY_CHECKED_AT,
  SALARY_PUBLISHED_AT,
  SALARY_SOURCES,
  SALARY_YEAR,
  SOCIAL_SECURITY_RATE,
  TABLE_SOURCES,
  type Career,
  type SalarySource,
} from "@/lib/salary-tables";
import { SITE_NAME, SITE_URL, truncateMeta } from "@/lib/seo";
import { publicCompanyName } from "@/lib/anonymous-company";

type PrivateData = Awaited<ReturnType<typeof getPrivateSalaryData>>;

/** «4 de dezembro de 2026» */
function longDate(iso: string) {
  return new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

/** L5 (04/12): fontes oficiais por baixo de cada tabela, num bloco que abre e fecha, com a data de verificação. */
export function TableSource({ sources, checkedAt = SALARY_CHECKED_AT }: { sources: SalarySource[]; checkedAt?: string }) {
  if (!sources.length) return null;
  return (
    <details className="group mt-4 border-t border-border pt-3 text-xs leading-5 text-muted">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 gap-y-0.5 [&::-webkit-details-marker]:hidden">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-primary">
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>
          {sources.length > 1 ? "Fontes oficiais verificadas" : "Fonte oficial verificada"} a {formatSourceDate(checkedAt)}
        </span>
        <span aria-hidden="true" className="hidden sm:inline">·</span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary underline-offset-2 group-hover:underline">
          Ver {sources.length > 1 ? `fontes (${sources.length})` : "fonte"}
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-primary transition-transform group-open:rotate-90">
            <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <ul className="mt-2 space-y-1 border-l-2 border-border pl-3">
        {sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} className="underline" rel="noopener" target="_blank">
              {source.label}
            </a>
            {source.date && ` (publicado a ${formatSourceDate(source.date)})`}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Valores das tabelas: separador de milhares sempre (1 657,04), sem «€» (vai na legenda), algarismos tabulares. */
const NUM2 = new Intl.NumberFormat("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const NUM0 = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 0, useGrouping: "always" });
const TH = "whitespace-nowrap pb-2 font-extrabold";
const TH_NUM = "whitespace-nowrap pb-2 pl-4 text-right font-extrabold";
const TD_NUM = "whitespace-nowrap py-2.5 pl-4 text-right";

function TableLegend() {
  return (
    <p className="mt-3 text-xs leading-5 text-muted">
      Valores em euros. Bruto/mês: remuneração base ilíquida; líquido/mês: estimativa para não casado sem dependentes
      (continente); bruto anual: 14 pagamentos (14 × bruto/mês; no computador, na última coluna).
    </p>
  );
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function buildCareerSalaryMetadata(career: Career): Metadata {
  const entry = careerEntry(career);
  const net = netMonthly(entry.gross).net;
  // 25s (09/12): «2026 e 2027» — as pesquisas de 2027 caíam no artigo do OE2027. URL igual.
  // Carreiras por escalões (sem estimativa de 2027) ficam com o título de 2026.
  const years = career2027(career) ? `${SALARY_YEAR} e ${SALARY_YEAR + 1}` : `${SALARY_YEAR}`;
  const title = `Salário de ${career.label} ${years}: tabela do SNS`;
  const description = truncateMeta(
    `Quanto ganha um ${career.label} em Portugal: ${formatEur(entry.gross)} brutos no início da carreira no SNS (cerca de ${formatEur(net)} líquidos). Tabela completa por categoria e posição, salários no privado e simulador.`,
    160,
  );
  const url = `/salarios/${career.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", siteName: SITE_NAME, locale: "pt_PT" },
  };
}

export function SalaryCareerView({
  career,
  privateData,
  jobsHref,
}: {
  career: Career;
  privateData: PrivateData;
  jobsHref: string;
}) {
  const entry = careerEntry(career);
  const entryNet = netMonthly(entry.gross);
  const range = careerRange(career);
  const byStep = career.scale === "escalao";
  const firstStep = byStep ? "1.º escalão" : "1.ª posição";
  const next = career2027(career);
  const nextEntry = next?.categories[0]?.positions[0];
  const allSources = [
    ...SALARY_SOURCES,
    ...(career.notice ? [{ label: career.notice.label, url: career.notice.url }] : []),
    ...(next?.sources ?? []),
  ];
  const pageUrl = `${SITE_URL}/salarios/${career.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": pageUrl,
    url: pageUrl,
    name: `Salário de ${career.label} em ${next ? `${SALARY_YEAR} e ${SALARY_YEAR + 1}` : SALARY_YEAR}`,
    inLanguage: "pt-PT",
    datePublished: SALARY_PUBLISHED_AT,
    dateModified: SALARY_CHECKED_AT,
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
    citation: allSources.map((source: SalarySource) => ({
      "@type": "CreativeWork",
      name: source.label,
      url: source.url,
      ...(source.date ? { datePublished: source.date } : {}),
    })),
  };
  const faq = [
    {
      q: `Quanto ganha um ${career.label} no início da carreira?`,
      a: `No SNS, o ${firstStep} da categoria de ${entry.category.toLowerCase()} corresponde a ${formatEur(entry.gross)} brutos por mês (${career.regime}), cerca de ${formatEur(entryNet.net)} líquidos para um contribuinte não casado e sem dependentes. Recebe 14 vezes por ano.`,
    },
    {
      q: `Qual é o salário máximo de um ${career.label} no SNS?`,
      a: `Na tabela de ${SALARY_YEAR}, os valores da carreira vão de ${formatEur(range.min)} a ${formatEur(range.max)} brutos por mês, consoante a categoria e ${byStep ? "o escalão" : "a posição remuneratória"}.`,
    },
    ...(next && nextEntry
      ? [
          {
            q: `Quanto vai ganhar um ${career.label} em ${SALARY_YEAR + 1}?`,
            a: `A tabela de ${SALARY_YEAR + 1} ainda não foi publicada. Com o acordo plurianual da função pública (60,52 € ou 2,30%, o que for maior)${next.levelShift ? ` e a subida de ${next.levelShift} níveis da tabela de enfermagem a 1 de janeiro de ${SALARY_YEAR + 1} (Decreto-Lei n.º 111/2024)` : ""}, a ${firstStep} de ${next.categories[0].name.toLowerCase()} deverá ficar em cerca de ${formatEur(nextEntry.estimate2027)} brutos por mês (hoje ${formatEur(nextEntry.gross2026)}). É uma estimativa nossa; o valor oficial sai no decreto-lei de atualização da tabela.`,
          },
        ]
      : []),
    ...(privateData
      ? [
          {
            q: `E no privado, quanto se paga a um ${career.label}?`,
            a: `Nos ${privateData.count} anúncios do privado com salário que analisámos nos últimos 6 meses, o valor mediano é ${formatEur(privateData.median)} brutos por mês (metade entre ${formatEur(privateData.p25)} e ${formatEur(privateData.p75)}).`,
          },
        ]
      : []),
  ];

  return (
    <>
      <Header />
      <main className="min-h-[70vh]">
        <section className="border-b border-border bg-surface py-8">
          <div className="page-container">
            <Breadcrumbs
              items={[
                { label: "Início", href: "/" },
                { label: "Salários", href: "/salarios" },
                { label: capitalize(career.label) },
              ]}
            />
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">
              Salário de {career.label} em {next ? `${SALARY_YEAR} e ${SALARY_YEAR + 1}` : SALARY_YEAR}
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-muted sm:text-base">
              {career.intro} No início da carreira no SNS, um {career.label} ganha{" "}
              <strong className="text-foreground">{formatEur(entry.gross)} brutos</strong> por mês
              (cerca de <strong className="text-foreground">{formatEur(entryNet.net)} líquidos</strong>).
            </p>
            <p className="mt-3 text-xs text-muted">
              Tabelas oficiais de {SALARY_YEAR} · fontes verificadas a{" "}
              <time dateTime={SALARY_CHECKED_AT}>{longDate(SALARY_CHECKED_AT)}</time>
            </p>
          </div>
        </section>

        <div className="page-container space-y-6 py-10">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">Início no SNS</p>
              <p className="mt-2 text-2xl font-extrabold">{formatEur(entry.gross)}</p>
              <p className="mt-1 text-sm text-muted">bruto · {formatEur(entryNet.net)} líquido</p>
            </div>
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">Tabela do SNS</p>
              <p className="mt-2 text-2xl font-extrabold">
                {formatEur(range.min)} – {formatEur(range.max)}
              </p>
              <p className="mt-1 text-sm text-muted">bruto mensal · {career.regime}</p>
            </div>
            <div className="content-card p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-muted">No privado</p>
              <p className="mt-2 text-2xl font-extrabold">
                {privateData ? formatEur(privateData.median) : "—"}
              </p>
              <p className="mt-1 text-sm text-muted">
                {privateData ? `mediana de ${privateData.count} anúncios` : "poucos anúncios com salário"}
              </p>
            </div>
          </div>

          {career.notice && (
            <p className="rounded-xl border border-border bg-surface p-4 text-sm leading-6 text-muted">
              {career.notice.text}{" "}
              <a href={career.notice.url} className="underline" rel="noopener" target="_blank">
                {career.notice.label}
              </a>
              .
            </p>
          )}

          {career.includes && (
            <p className="text-sm leading-6 text-muted">
              Inclui: {career.includes.join(", ")}.
            </p>
          )}

          {privateData && privateData.recent.length > 0 && (
            <section className="content-card p-5">
              <h2 className="text-lg font-extrabold">Vagas abertas com salário</h2>
              <ul className="mt-3 divide-y divide-border">
                {privateData.recent.map((ad) => (
                  <li key={ad.slug} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                    <span className="min-w-0">
                      <Link href={`/vagas/${ad.slug}`} className="font-semibold hover:text-primary">
                        {ad.title}
                      </Link>
                      <span className="block text-sm text-muted">
                        {publicCompanyName(ad.company)} · {ad.district}
                      </span>
                    </span>
                    <span className="text-sm font-bold text-primary">{ad.salaryText}</span>
                  </li>
                ))}
              </ul>
              <Link href={jobsHref} className="button button-secondary mt-4 inline-flex">
                Ver todas as vagas de {career.label}
              </Link>
            </section>
          )}

          {career.categories.map((category) => (
            <section key={category.name} className="content-card min-w-0 p-5">
              <h2 className="text-lg font-extrabold">{category.name}</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[17rem] text-left text-sm tabular-nums sm:min-w-[21rem]">
                  <thead className="text-[0.7rem] uppercase tracking-wider text-muted">
                    <tr className="border-b border-border">
                      <th className={TH}>{byStep ? "Escalão" : "Posição"}</th>
                      <th className={`${TH} pl-3`}>{byStep ? "Índice" : "Nível TRU"}</th>
                      <th className={TH_NUM}>Bruto/mês</th>
                      <th className={TH_NUM}>Líquido/mês</th>
                      <th className={`${TH_NUM} hidden sm:table-cell`}>Bruto anual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {category.positions.map((position) => (
                      <tr key={position.position} className="border-b border-border last:border-0">
                        <td className="py-2.5">{category.positions.length > 1 ? `${position.position}.${byStep ? "º" : "ª"}` : "—"}</td>
                        <td className="py-2.5 pl-3 text-muted">{position.level}</td>
                        <td className={`${TD_NUM} font-semibold`}>{NUM2.format(position.gross)}</td>
                        <td className={`${TD_NUM} font-semibold text-primary`}>{NUM2.format(netMonthly(position.gross).net)}</td>
                        <td className={`${TD_NUM} hidden text-muted sm:table-cell`}>{NUM0.format(position.gross * 14)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <TableLegend />
              <TableSource sources={TABLE_SOURCES} />
            </section>
          ))}

          {next && (
            <section id="2027" className="content-card min-w-0 scroll-mt-4 p-5">
              <h2 className="text-lg font-extrabold">E em {SALARY_YEAR + 1}? O que já se sabe</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-muted">
                <li>
                  O acordo plurianual assinado pelo Governo com a FESAP e a Frente Sindical (21 de janeiro de{" "}
                  {SALARY_YEAR}) prevê para {SALARY_YEAR + 1} um aumento de {NUM2.format(RAISE_2027_MIN)} € ou de 2,30%,
                  o que for maior. A base remuneratória da Administração Pública passa de {NUM2.format(BRAP_2026)} € para{" "}
                  {NUM2.format(BRAP_2027)} €.
                </li>
                {next.levelShift > 0 && (
                  <li>
                    Na carreira de enfermagem, o Decreto-Lei n.º 111/2024 já fixou que a 1 de janeiro de{" "}
                    {SALARY_YEAR + 1} todas as posições sobem {next.levelShift} níveis da tabela remuneratória única (anexo IV).
                  </li>
                )}
                <li>
                  Os valores oficiais só saem com o decreto-lei de atualização da tabela (o de {SALARY_YEAR} foi publicado a 30
                  de janeiro). Os valores abaixo são <strong className="text-foreground">estimativas nossas</strong>, com
                  essas regras.
                </li>
              </ul>
              {next.categories.map((category) => (
                <div key={category.name} className="mt-5">
                  <h3 className="font-bold">{category.name}</h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[17rem] text-left text-sm tabular-nums sm:min-w-[21rem]">
                      <thead className="text-[0.7rem] uppercase tracking-wider text-muted">
                        <tr className="border-b border-border">
                          <th className={TH}>Posição</th>
                          {next.levelShift > 0 && <th className={`${TH} pl-3`}>Nível TRU</th>}
                          <th className={TH_NUM}>{SALARY_YEAR}</th>
                          <th className={TH_NUM}>{SALARY_YEAR + 1} (estim.)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {category.positions.map((position) => (
                          <tr key={position.position} className="border-b border-border last:border-0">
                            <td className="py-2.5">{category.positions.length > 1 ? `${position.position}.ª` : "—"}</td>
                            {next.levelShift > 0 && (
                              <td className="py-2.5 pl-3 text-muted">
                                {position.level2026} → {position.level2027}
                              </td>
                            )}
                            <td className={`${TD_NUM} text-muted`}>{NUM2.format(position.gross2026)}</td>
                            <td className={`${TD_NUM} font-semibold`}>{NUM2.format(position.estimate2027)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              <p className="mt-3 text-xs leading-5 text-muted">
                Valores brutos mensais em euros. Estimativa de {SALARY_YEAR + 1}: valor de {SALARY_YEAR} do nível
                {next.levelShift > 0 ? ` de ${SALARY_YEAR + 1}` : ""} mais {NUM2.format(RAISE_2027_MIN)} € ou 2,30% (o maior),
                arredondado ao cêntimo. Pode diferir do valor oficial.
              </p>
              <TableSource sources={next.sources} checkedAt={SALARY_2027_CHECKED_AT} />
            </section>
          )}

          {!(privateData && privateData.recent.length > 0) && (
            <Link href={jobsHref} className="button button-secondary inline-flex">
              Ver vagas de {career.label}
            </Link>
          )}

          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">Como calculamos o salário líquido</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Líquido estimado = bruto mensal − {Math.round(SOCIAL_SECURITY_RATE * 100)}% de descontos para a
              Segurança Social ou CGA − retenção na fonte de IRS. A retenção segue as tabelas do{" "}
              <a href={SALARY_SOURCES[1].url} className="underline" rel="noopener" target="_blank">
                Despacho n.º 233-A/2026
              </a>{" "}
              (trabalho dependente, continente) para um contribuinte não casado e sem dependentes. Não
              descontamos a ADSE (3,5%, opcional) nem quotas sindicais. É uma estimativa da retenção mensal: o
              imposto final só se apura na declaração anual de IRS. Os valores brutos vêm das tabelas indicadas
              por baixo de cada quadro.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-extrabold">Calcula o teu salário líquido</h2>
            <NetSalarySimulator initialGross={entry.gross} />
          </section>


          <section className="content-card p-5">
            <h2 className="text-lg font-extrabold">Perguntas frequentes</h2>
            <div className="mt-4 space-y-5">
              {faq.map((item) => (
                <div key={item.q}>
                  <h3 className="font-bold">{item.q}</h3>
                  <p className="mt-1 text-sm leading-6 text-muted">{item.a}</p>
                </div>
              ))}
            </div>
          </section>

          <p className="text-xs leading-5 text-muted">
            Valores brutos ilíquidos; o líquido é uma estimativa para não casado sem dependentes (continente). As
            fontes oficiais de cada tabela, com a data, estão por baixo dela; as do cálculo do líquido, em «Como
            calculamos o salário líquido».
          </p>
        </div>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      </main>
      <Footer />
    </>
  );
}
