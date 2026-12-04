import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { getJobs } from "@/lib/jobs-data";
import { cmsPageMetadata, renderCmsPage } from "@/lib/cms-pages-render";
import { getLegal } from "@/lib/legal-data";
import { sourceGroups, type SourceGroup } from "@/lib/methodology";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { JOB_SOURCES } from "@/lib/sources";

/**
 * L2 (04/12, OK do utilizador «avança com o L2»): «Como recolhemos as vagas» — metodologia (fontes reais de hoje, frequência, o que
 * fazemos, correções). Sinal de confiança para o Google depois do core update de novembro. Texto do CMS (com
 * {{sources_list}} fornecido aqui); sem a página no CMS vale o JSX abaixo, com o mesmo conteúdo.
 */
const PATH = "/como-recolhemos-as-vagas";
const UPDATED = "2026-12-04";
const DESCRIPTION = `De onde vêm as vagas do ${SITE_NAME}: as fontes oficiais e os portais que consultamos todos os dias, de quanto em quanto tempo atualizamos e como retiramos os anúncios expirados ou repetidos.`;

const FALLBACK_METADATA: Metadata = {
  title: "Como recolhemos as vagas",
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: `Como recolhemos as vagas | ${SITE_NAME}`, description: DESCRIPTION, url: PATH, type: "website" },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("como-recolhemos-as-vagas", FALLBACK_METADATA);
}

// Números do dia: regenera de hora a hora.
export const revalidate = 3600;

const nf = new Intl.NumberFormat("pt-PT");

function SourcesList({ groups }: { groups: SourceGroup[] }) {
  return (
    <>
      {groups.map((group) => (
        <section key={group.kind}>
          <h3>
            {group.label} ({nf.format(group.total)} {group.total === 1 ? "vaga" : "vagas"})
          </h3>
          <ul className="list-disc space-y-1 pl-5">
            {group.items.map((item) => (
              <li key={item.id}>
                <a href={item.url} rel="nofollow">
                  {item.name}
                </a>
                : {nf.format(item.count)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export default async function MethodologyPage() {
  const legal = getLegal();
  const jobs = await getJobs();
  const groups = sourceGroups(jobs, JOB_SOURCES);
  const activeSources = groups.reduce((sum, g) => sum + g.items.length, 0);
  const list = <SourcesList groups={groups} />;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `Como recolhemos as vagas | ${SITE_NAME}`,
    url: `${SITE_URL}${PATH}`,
    inLanguage: "pt-PT",
    description: DESCRIPTION,
    dateModified: UPDATED,
    about: { "@id": `${SITE_URL}/#organization` },
  };

  const cms = await renderCmsPage("como-recolhemos-as-vagas", { jsonLd, components: { sources_list: list } });
  if (cms) {
    return (
      <>
        <Header />
        <main className="page-container py-14">{cms}</main>
        <Footer />
      </>
    );
  }
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page mx-auto max-w-3xl">
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
          <p className="section-kicker">Metodologia</p>
          <h1>Como recolhemos as vagas</h1>
          <p>
            O {SITE_NAME} não publica anúncios próprios: reúne as vagas na saúde que hospitais, clínicas, IPSS,
            farmácias, entidades públicas e portais de emprego publicam, e junta-as num só sítio, com filtros por
            profissão e distrito. Hoje são <strong>{nf.format(jobs.length)}</strong> vagas ativas de{" "}
            <strong>{nf.format(activeSources)}</strong> fontes.
          </p>

          <h2>De onde vêm as vagas</h2>
          <p>As fontes com pelo menos uma vaga ativa hoje, com o número de vagas de cada uma:</p>
          {list}

          <h2>De quanto em quanto tempo atualizamos</h2>
          <p>
            Consultamos todas as fontes quatro vezes por dia, de seis em seis horas. As vagas novas entram logo nas
            listagens e nos alertas por email; as que a fonte retira ou cujo prazo termina saem das listagens.
          </p>

          <h2>O que fazemos com os anúncios</h2>
          <ul>
            <li>
              <strong>Um anúncio, uma página:</strong> quando a mesma vaga aparece em mais de uma fonte, mostramos uma
              só página.
            </li>
            <li>
              <strong>Prazos:</strong> quando o prazo termina ou a fonte retira o anúncio, a vaga sai das listagens.
              Trinta dias depois, a página da vaga encerrada passa a responder «410» para o Google a retirar dos
              resultados (continua a mostrar vagas semelhantes a quem chegar por uma ligação antiga).
            </li>
            <li>
              <strong>Salário só quando o anúncio o indica:</strong> nas vagas não estimamos nem inventamos salários; as
              tabelas de <Link href="/salarios">salários</Link> vêm das fontes oficiais que citamos.
            </li>
            <li>
              <strong>Só o que é útil:</strong> não propomos aos motores de pesquisa as páginas com muito poucas vagas,
              para não repetir conteúdo que já existe noutros sítios.
            </li>
          </ul>

          <h2>Não somos a entidade empregadora</h2>
          <p>
            Não selecionamos candidatos nem recebemos currículos. A candidatura faz-se sempre no site da entidade, que é
            a referência para requisitos e prazos. Mais pormenores em <Link href="/como-funciona">Como funciona</Link> e
            em <Link href="/sobre-nos">Sobre nós</Link>.
          </p>

          <h2>Correções e remoções</h2>
          <p>
            Encontrou um erro numa vaga, ou é a entidade que a publicou e quer que a retiremos? Escreva para{" "}
            <a href={`mailto:${legal.owner.email}`}>{legal.owner.email}</a> com a ligação da página da vaga.
          </p>
          <p className="text-sm text-muted">Última atualização: 4 de dezembro de 2026.</p>
        </article>
      </main>
      <Footer />
    </>
  );
}
