import type { Metadata } from "next";
import Link from "@/components/site-link";
import {
  CrossLinks,
  DataPageShell,
  DataTable,
  Methodology,
  NameLink,
  Stat,
  dateBR,
  datasetLd,
  int,
  pct,
} from "@/components/data-page-ui";
import { DATA_MIN, getScalesData, ROLE_TITLE } from "@/lib/data-pages";
import { SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const PATH = "/dados/escalas-12x36-saude";
const title = "Vagas 12x36 na saúde: profissões, estados e empresas que anunciam a escala";
const description =
  "Quantas vagas de saúde anunciam escala 12x36, 6x1, 5x2 ou plantão, em quais profissões, estados e empresas. Números calculados com vagas reais, atualizados todos os dias.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: PATH },
  openGraph: { title, description, url: PATH, type: "website", siteName: SITE_NAME, locale: "pt_BR" },
};

const cell = (count: number, total: number) => (count >= DATA_MIN ? `${int(count)} (${pct(count, total)})` : "—");

export default async function ScalesPage() {
  const data = await getScalesData();
  const updated = dateBR(data.generatedAt);
  const { overall } = data;

  const jsonLd = datasetLd({
    path: PATH,
    name: "Escalas de trabalho anunciadas nas vagas de saúde no Brasil (12x36, 6x1, 5x2)",
    description: `Número e proporção de vagas de saúde abertas no Brasil que anunciam escala 12x36, 6x1, 5x2 ou plantão, por profissão, estado e empregador, a partir do texto dos anúncios reunidos pelo ${SITE_NAME}. Não inclui concursos públicos.`,
    generatedAt: data.generatedAt,
    measured: ["Vagas com escala 12x36", "Vagas com escala 6x1", "Vagas com escala 5x2", "Vagas com plantão", "Proporção por profissão e estado"],
    keywords: ["vagas 12x36", "escala 12x36 saúde", "plantão enfermagem", "vagas 6x1"],
    items: data.employers.slice(0, 10).map((row) => ({ name: row.name, url: row.path })),
  });

  const roleRows = (rows: typeof data.byRole) =>
    rows.map((row) => ({
      key: row.label,
      cells: [
        <NameLink key="n" href={row.href}>{row.label}</NameLink>,
        int(row.total),
        cell(row.twelve, row.total),
        cell(row.six1, row.total),
        cell(row.five2, row.total),
        cell(row.plantao, row.total),
      ],
    }));
  const scaleColumns = [
    { header: "Vagas", align: "right" as const },
    { header: "12x36", align: "right" as const },
    { header: "6x1", align: "right" as const },
    { header: "5x2", align: "right" as const },
    { header: "Plantão", align: "right" as const },
  ];

  return (
    <DataPageShell
      title="Escalas 12x36"
      h1="Vagas 12x36 na saúde: onde a escala aparece e quem anuncia"
      updated={updated}
      jsonLd={jsonLd}
      intro={
        <>
          Das {int(overall.total)} vagas de saúde abertas, {int(overall.twelve)} anunciam escala 12x36. Veja por
          profissão, por estado e por empresa, e compare com 6x1, 5x2 e plantão.
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={int(overall.twelve)} label={`vagas citam escala 12x36 (${pct(overall.twelve, overall.total)} do total)`} />
        <Stat value={int(overall.six1)} label={`vagas citam escala 6x1 (${pct(overall.six1, overall.total)})`} />
        <Stat value={int(overall.five2)} label={`vagas citam escala 5x2 (${pct(overall.five2, overall.total)})`} />
        <Stat value={int(overall.plantao)} label={`vagas citam plantão (${pct(overall.plantao, overall.total)})`} />
      </div>

      <p className="text-sm leading-7 text-muted">
        Só {pct(data.anyScale, overall.total)} das vagas citam 12x36, 6x1 ou 5x2 no anúncio: nas demais, a escala
        não é informada e vale perguntar antes de se candidatar.
      </p>

      <DataTable
        heading="Escala por profissão"
        caption="Vagas que citam cada escala no anúncio e a proporção sobre o total de vagas da profissão."
        columns={[{ header: "Profissão" }, ...scaleColumns]}
        rows={roleRows(data.byRole)}
      />

      {data.roleStates.length > 0 && (
        <section className="content-card p-5">
          <h2 className="text-lg font-extrabold">Onde há mais vagas 12x36, por profissão</h2>
          <p className="mt-1 text-sm leading-6 text-muted">Estados com mais vagas 12x36 em cada profissão.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {data.roleStates.map((row) => (
              <div key={row.role}>
                <h3 className="text-sm font-extrabold">
                  {row.jobsHref ? (
                    <Link href={row.jobsHref} className="text-primary hover:underline">
                      Vagas 12x36 de {ROLE_TITLE[row.role]}
                    </Link>
                  ) : (
                    <>Vagas 12x36 de {ROLE_TITLE[row.role]}</>
                  )}{" "}
                  <span className="font-normal text-muted">({int(row.total)} no Brasil)</span>
                </h3>
                <ol className="mt-2 space-y-1 text-sm">
                  {row.states.map((state) => (
                    <li key={state.state} className="flex justify-between gap-3 border-t border-border py-1.5">
                      <NameLink href={state.href}>{state.state}</NameLink>
                      <span className="tabular-nums text-muted">{int(state.count)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      )}

      <DataTable
        heading="Vagas 12x36 por estado"
        caption="Os estados com mais vagas que citam a escala 12x36."
        columns={[{ header: "Estado" }, ...scaleColumns]}
        rows={roleRows(data.byState)}
      />

      <DataTable
        heading="Empresas que mais anunciam vagas 12x36"
        caption="Empregadores com mais vagas que citam a escala 12x36 e a proporção sobre todas as vagas da empresa."
        columns={[{ header: "Empresa" }, { header: "Vagas 12x36", align: "right" }, { header: "% das vagas da empresa", align: "right" }]}
        rows={data.employers.map((employer) => ({
          key: employer.path,
          bar: employer.count / (data.employers[0]?.count || 1),
          cells: [<NameLink key="n" href={employer.path}>{employer.name}</NameLink>, int(employer.count), pct(employer.count, employer.total)],
        }))}
      />

      <CrossLinks
        links={[
          { href: "/vagas/tecnico-de-enfermagem", label: "Vagas de técnico de enfermagem", text: "Todas as vagas abertas, com filtro por estado." },
          { href: "/salarios/tecnico-de-enfermagem", label: "Salário de técnico de enfermagem", text: "O que as vagas anunciam, comparado ao piso." },
          { href: "/noticias/vagas-tecnico-de-enfermagem-salario-escala-12x36", label: "Técnico de enfermagem: salário e 12x36", text: "Análise detalhada da função." },
          { href: "/dados/empresas-que-mais-contratam", label: "Empresas que mais contratam", text: "Ranking por profissão e estado." },
          { href: "/empresas", label: "Todas as empresas", text: "Vagas, áreas e salários de cada empregador." },
          { href: "/dados", label: "Panorama do mercado", text: "Vagas por estado, profissão, setor e contrato." },
        ]}
      />

      <Methodology updated={updated}>
        <p>
          A escala vem do texto do anúncio (título, descrição e requisitos): contamos a vaga quando cita “12x36”
          (12 horas de trabalho por 36 de descanso), “6x1”, “5x2” ou “plantão/plantonista”. Uma vaga pode citar
          mais de uma escala (por exemplo, 12x36 e 5x2 para turnos diferentes), por isso as colunas não somam o
          total. Vagas que não citam escala não são contadas em nenhuma coluna.
        </p>
        <p>
          O que a empresa escreve no anúncio pode não ser a escala final do contrato: confirme na candidatura. “—”
          significa menos de {DATA_MIN} vagas, número que não mostramos. A tabela por profissão só lista profissões
          com pelo menos 20 vagas e {DATA_MIN} que citem escala.
        </p>
      </Methodology>
    </DataPageShell>
  );
}
