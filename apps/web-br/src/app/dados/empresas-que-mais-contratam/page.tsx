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
} from "@/components/data-page-ui";
import { getEmployersRanking, ROLE_TITLE } from "@/lib/data-pages";
import { SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const PATH = "/dados/empresas-que-mais-contratam";
const title = "Empresas que mais contratam na saúde: ranking por profissão e estado";
const description =
  "Quais hospitais, redes e laboratórios têm mais vagas abertas de técnico de enfermagem, enfermeiro, farmacêutico e outras profissões, e em que estados. Ranking calculado com vagas reais, atualizado todos os dias.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: PATH },
  openGraph: { title, description, url: PATH, type: "website", siteName: SITE_NAME, locale: "pt_BR" },
};

const slugId = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export default async function EmployersRankingPage() {
  const data = await getEmployersRanking();
  const updated = dateBR(data.generatedAt);
  const lead = data.roles[0];
  const leadTop = lead?.employers[0];
  const leadState = lead?.states[0];

  const jsonLd = datasetLd({
    path: PATH,
    name: "Empresas com mais vagas abertas na saúde, por profissão e estado",
    description: `Ranking dos empregadores com mais vagas de saúde abertas no Brasil, por profissão e por estado, calculado com as vagas ativas reunidas pelo ${SITE_NAME}. Só inclui empregadores com pelo menos 5 vagas na categoria; não inclui concursos públicos.`,
    generatedAt: data.generatedAt,
    measured: ["Vagas abertas por empregador e profissão", "Vagas abertas por empregador e estado"],
    keywords: ["empresas que mais contratam saúde", "hospitais contratando", "empresas que contratam técnico de enfermagem"],
    items: data.roles.flatMap((role) => role.employers.slice(0, 5)).filter((row, i, all) => all.findIndex((r) => r.path === row.path) === i).map((row) => ({ name: row.name, url: row.path })),
  });

  return (
    <DataPageShell
      title="Empresas que mais contratam"
      h1="Empresas que mais contratam na saúde, por profissão e estado"
      updated={updated}
      jsonLd={jsonLd}
      intro={
        <>
          Quem tem mais vagas abertas agora: o ranking dos empregadores de {int(data.total)} vagas de saúde,
          separado por profissão e por estado, com ligação para a página de cada empresa e para as vagas.
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={int(data.total)} label="vagas de saúde abertas" />
        <Stat value={int(data.employerPages)} label="empregadores com página própria" />
        {leadTop && (
          <Stat
            value={int(leadTop.count)}
            label={`vagas de ${ROLE_TITLE[lead.role]} em ${leadTop.name}, o maior empregador da função`}
          />
        )}
        {leadState && (
          <Stat
            value={int(leadState.employers[0].count)}
            label={`vagas de ${ROLE_TITLE[lead.role]} em ${leadState.state} na ${leadState.employers[0].name}`}
          />
        )}
      </div>

      <nav aria-label="Profissões" className="content-card p-5">
        <h2 className="text-lg font-extrabold">Escolha a profissão</h2>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {data.roles.map((role) => (
            <li key={role.role}>
              <a
                href={`#${slugId(role.role)}`}
                className="inline-block rounded-full border border-border bg-surface px-3 py-1.5 font-semibold hover:border-primary"
              >
                {role.role}
              </a>
            </li>
          ))}
          <li>
            <a
              href="#por-estado"
              className="inline-block rounded-full border border-border bg-surface px-3 py-1.5 font-semibold hover:border-primary"
            >
              Por estado
            </a>
          </li>
        </ul>
      </nav>

      {data.roles.map((role) => {
        const max = role.employers[0]?.count ?? 1;
        return (
          <div key={role.role} className="space-y-4">
            <DataTable
              id={slugId(role.role)}
              heading={`Empresas que mais contratam ${ROLE_TITLE[role.role]}`}
              caption={
                <>
                  {int(role.total)} vagas abertas no Brasil.{" "}
                  {role.jobsHref && (
                    <Link href={role.jobsHref} className="font-semibold text-primary hover:underline">
                      Ver vagas de {ROLE_TITLE[role.role]}
                    </Link>
                  )}
                  {role.jobsHref && role.salaryHref && " · "}
                  {role.salaryHref && (
                    <Link href={role.salaryHref} className="font-semibold text-primary hover:underline">
                      Quanto paga
                    </Link>
                  )}
                </>
              }
              columns={[
                { header: "Empresa" },
                { header: "Vagas", align: "right" },
              ]}
              rows={role.employers.map((employer) => ({
                key: employer.path,
                bar: employer.count / max,
                cells: [<NameLink key="n" href={employer.path}>{employer.name}</NameLink>, int(employer.count)],
              }))}
            />
            {role.states.length > 0 && (
              <details className="content-card p-5">
                <summary className="cursor-pointer text-sm font-extrabold">
                  {role.role}: quem mais contrata em cada estado
                </summary>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {role.states.map((state) => (
                    <div key={state.state}>
                      <h3 className="text-sm font-extrabold">
                        {state.jobsHref ? (
                          <Link href={state.jobsHref} className="text-primary hover:underline">
                            {role.role} em {state.state}
                          </Link>
                        ) : (
                          <>
                            {role.role} em {state.state}
                          </>
                        )}{" "}
                        <span className="font-normal text-muted">({int(state.total)} vagas)</span>
                      </h3>
                      <ol className="mt-2 space-y-1 text-sm">
                        {state.employers.map((employer) => (
                          <li key={employer.path} className="flex justify-between gap-3 border-t border-border py-1.5">
                            <NameLink href={employer.path}>{employer.name}</NameLink>
                            <span className="tabular-nums text-muted">{int(employer.count)}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        );
      })}

      <section id="por-estado" className="scroll-mt-24 space-y-4">
        <h2 className="text-lg font-extrabold">Quem mais contrata em cada estado</h2>
        <p className="text-sm leading-6 text-muted">
          Os estados com mais vagas de saúde e os empregadores que lideram em cada um, com a função em que mais
          contratam.
        </p>
        <div className="grid gap-6 lg:grid-cols-2">
          {data.states.map((state) => (
            <DataTable
              key={state.state}
              level={3}
              heading={`Empresas que mais contratam em ${state.state}`}
              caption={
                <>
                  {int(state.total)} vagas abertas.{" "}
                  {state.jobsHref && (
                    <Link href={state.jobsHref} className="font-semibold text-primary hover:underline">
                      Ver vagas em {state.state}
                    </Link>
                  )}
                </>
              }
              columns={[{ header: "Empresa" }, { header: "Mais vagas em" }, { header: "Vagas", align: "right" }]}
              rows={state.employers.map((employer) => ({
                key: employer.path,
                cells: [
                  <NameLink key="n" href={employer.path}>{employer.name}</NameLink>,
                  employer.topRole ?? "—",
                  int(employer.count),
                ],
              }))}
            />
          ))}
        </div>
      </section>

      <CrossLinks
        links={[
          { href: "/dados", label: "Panorama do mercado", text: "Vagas por estado, profissão, setor e contrato." },
          { href: "/empresas", label: "Todas as empresas", text: "Página de cada empregador com vagas, áreas e salários." },
          { href: "/salarios", label: "Salários na saúde", text: "Quanto pagam as vagas, função a função." },
          { href: "/dados/escalas-12x36-saude", label: "Vagas 12x36", text: "Quais profissões, estados e empresas anunciam a escala." },
          { href: "/dados/vagas-pcd-saude", label: "Vagas para PCD", text: "Empregadores e profissões com vagas abertas a PCD." },
        ]}
      />

      <Methodology updated={updated}>
        <p>
          O ranking conta vagas abertas por empregador (nome agrupado como nas páginas de /empresas). A profissão
          segue a classificação do anúncio; técnico, auxiliar de enfermagem e enfermeiro são separados pelo título
          da vaga. Empregadores anónimos (“confidencial”) e os que não têm página própria não entram. Uma empresa
          só aparece numa tabela com pelo menos 5 vagas nessa categoria; por isso os rankings por estado podem ter
          menos de 5 linhas. Vagas nacionais ou remotas, sem estado, só contam nos totais por profissão.
        </p>
        <p>
          Não é um ranking de qualidade nem de tamanho da empresa: mostra quantas vagas cada uma tem anunciadas
          nas fontes que o {SITE_NAME} acompanha, e empresas que publicam em plataformas que não acompanhamos
          podem ter menos vagas aqui do que na realidade.
        </p>
      </Methodology>
    </DataPageShell>
  );
}
