import type { Metadata } from "next";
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
import { DATA_MIN, getPcdData } from "@/lib/data-pages";
import { SITE_NAME } from "@/lib/seo";

export const dynamic = "force-static";
export const revalidate = 3600;

const PATH = "/dados/vagas-pcd-saude";
const title = "Vagas para PCD na saúde: empresas, profissões e estados com vagas abertas";
const description =
  "Quantas vagas de saúde estão abertas a pessoas com deficiência (PCD), quais empresas, profissões, estados e cidades têm mais. Números calculados com vagas reais, atualizados todos os dias.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: PATH },
  openGraph: { title, description, url: PATH, type: "website", siteName: SITE_NAME, locale: "pt_BR" },
};

export default async function PcdPage() {
  const data = await getPcdData();
  const updated = dateBR(data.generatedAt);

  const jsonLd = datasetLd({
    path: PATH,
    name: "Vagas de saúde abertas a pessoas com deficiência (PCD) no Brasil",
    description: `Número de vagas de saúde abertas no Brasil que indicam no anúncio que são abertas ou exclusivas para pessoas com deficiência (PCD), por profissão, estado, cidade e empregador, a partir das vagas reunidas pelo ${SITE_NAME}. Não inclui concursos públicos.`,
    generatedAt: data.generatedAt,
    measured: ["Vagas abertas a PCD", "Vagas exclusivas para PCD", "Vagas PCD por profissão", "Vagas PCD por estado", "Vagas PCD por empregador"],
    keywords: ["vagas PCD saúde", "vagas para pessoas com deficiência", "emprego PCD hospital", "vagas PCD enfermagem"],
    items: data.employers.slice(0, 10).map((row) => ({ name: row.name, url: row.path })),
  });

  return (
    <DataPageShell
      title="Vagas PCD"
      h1="Vagas para PCD na saúde: quem contrata, onde e em que profissões"
      updated={updated}
      jsonLd={jsonLd}
      intro={
        <>
          {int(data.pcd)} das {int(data.total)} vagas de saúde abertas indicam no anúncio que aceitam pessoas com
          deficiência (PCD). Veja as empresas, profissões, estados e cidades com mais vagas.
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={int(data.pcd)} label="vagas abertas a PCD" />
        <Stat value={pct(data.pcd, data.total)} label="das vagas de saúde abertas" />
        <Stat value={int(data.exclusive)} label="vagas com indicação de exclusivas para PCD" />
        {data.employers[0] && (
          <Stat value={int(data.employers[0].count)} label={`vagas PCD em ${data.employers[0].name}, a empresa com mais`} />
        )}
      </div>

      <DataTable
        heading="Vagas PCD por profissão"
        caption="Vagas abertas a PCD em cada profissão e a proporção sobre o total de vagas da profissão."
        columns={[{ header: "Profissão" }, { header: "Vagas PCD", align: "right" }, { header: "% da profissão", align: "right" }]}
        rows={data.byRole.map((row) => ({
          key: row.label,
          bar: row.pcd / (data.byRole[0]?.pcd || 1),
          cells: [<NameLink key="n" href={row.href}>{row.label}</NameLink>, int(row.pcd), pct(row.pcd, row.total)],
        }))}
      />

      <DataTable
        heading="Empresas com mais vagas para PCD"
        caption="Empregadores com mais vagas abertas a PCD e a proporção sobre todas as vagas da empresa."
        columns={[{ header: "Empresa" }, { header: "Vagas PCD", align: "right" }, { header: "% das vagas da empresa", align: "right" }]}
        rows={data.employers.map((employer) => ({
          key: employer.path,
          bar: employer.count / (data.employers[0]?.count || 1),
          cells: [<NameLink key="n" href={employer.path}>{employer.name}</NameLink>, int(employer.count), pct(employer.count, employer.total)],
        }))}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <DataTable
          heading="Vagas PCD por estado"
          columns={[{ header: "Estado" }, { header: "Vagas PCD", align: "right" }, { header: "% do estado", align: "right" }]}
          rows={data.byState.map((row) => ({
            key: row.label,
            cells: [<NameLink key="n" href={row.href}>{row.label}</NameLink>, int(row.pcd), pct(row.pcd, row.total)],
          }))}
        />
        <DataTable
          heading="Cidades com mais vagas PCD"
          columns={[{ header: "Cidade" }, { header: "Vagas PCD", align: "right" }]}
          rows={data.cities.map((row) => ({ key: row.label, cells: [row.label, int(row.count)] }))}
        />
      </div>

      <CrossLinks
        links={[
          ...data.roleLinks.slice(0, 3).map((link) => ({
            href: link.href!,
            label: `Vagas de ${link.role}`,
            text: "Todas as vagas abertas da profissão.",
          })),
          { href: "/dados/empresas-que-mais-contratam", label: "Empresas que mais contratam", text: "Ranking por profissão e estado." },
          { href: "/empresas", label: "Todas as empresas", text: "Vagas, áreas e salários de cada empregador." },
          { href: "/salarios", label: "Salários na saúde", text: "O que as vagas anunciam, função a função." },
          { href: "/dados", label: "Panorama do mercado", text: "Vagas por estado, profissão, setor e contrato." },
        ]}
      />

      <Methodology updated={updated}>
        <p>
          Contamos a vaga como aberta a PCD quando o título ou o texto do anúncio diz que a vaga é para PCD ou para
          pessoas com deficiência (por exemplo, “vaga também para PCD”, “exclusiva para PCD”, “todas as vagas são
          disponíveis para pessoas com deficiência”). Textos genéricos de diversidade, que só citam a deficiência
          numa lista de grupos, não contam. As “exclusivas” são as que usam a palavra “exclusiva/exclusivo” junto de
          PCD.
        </p>
        <p>
          Muitas empresas publicam a mesma frase em todas as vagas; por isso a proporção da empresa pode chegar a
          100%. A indicação vem do anúncio e não substitui a confirmação com o empregador. Estados, cidades e
          empresas só aparecem com pelo menos {DATA_MIN} vagas PCD.
        </p>
      </Methodology>
    </DataPageShell>
  );
}
