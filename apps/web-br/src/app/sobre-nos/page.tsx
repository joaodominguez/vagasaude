import type { Metadata } from "next";
import Link from "@/components/site-link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { cmsPageMetadata, renderCmsPage, siteCounts } from "@/lib/cms-pages-render";
import { getPortals } from "@/lib/cms-pages";
import { getLegal } from "@/lib/legal-data";
import { SITE_NAME, SITE_URL, absoluteUrl } from "@/lib/seo";
import { getSocialLinks } from "@/lib/site-social";
import { PARENT_BRAND } from "@/lib/legal-owner";

/**
 * Sobre nós (plano L1, 03/12/2026): quem está por trás do site. O VagaSaúde é um portal da Quase (quase.pt),
 * marca da Truecode, Lda. Números calculados com os dados do dia. Com CMS_PAGES=1 o texto vem do CMS (sobre-nos.md).
 */
const DESCRIPTION = `${SITE_NAME} é um dos oito portais da Quase: vagas de emprego e concursos na saúde no Brasil, reunidos todos os dias a partir das fontes oficiais. Quem somos, como trabalhamos e como falar com a gente.`;

const FALLBACK_METADATA: Metadata = {
  title: "Sobre nós",
  description: DESCRIPTION,
  alternates: { canonical: "/sobre-nos" },
  robots: { index: true, follow: true },
  openGraph: {
    title: `Sobre nós | ${SITE_NAME}`,
    description: DESCRIPTION,
    url: "/sobre-nos",
    type: "website",
    siteName: SITE_NAME,
    locale: "pt_BR",
  },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("sobre-nos", FALLBACK_METADATA);
}

// Números do dia: a página se regenera de hora em hora (o prerender do build não tem os dados, ver strip-isr.py).
export const revalidate = 3600;

export default async function AboutPage() {
  const legal = getLegal();
  const owner = legal.owner;
  const parent = legal.parentBrand ?? PARENT_BRAND;
  const portals = getPortals();
  const counts = await siteCounts();
  const social = await getSocialLinks();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `Sobre nós | ${SITE_NAME}`,
    url: `${SITE_URL}/sobre-nos`,
    inLanguage: "pt-BR",
    about: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: absoluteUrl("/icon.svg"),
      email: owner.email,
      sameAs: social.map((s) => s.url),
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: owner.email, availableLanguage: "pt-BR" },
      parentOrganization: {
        "@type": "Organization",
        name: PARENT_BRAND.name,
        url: PARENT_BRAND.url,
        legalName: PARENT_BRAND.legalName,
        taxID: PARENT_BRAND.taxId,
        address: { "@type": "PostalAddress", ...PARENT_BRAND.address },
      },
    },
  };

  const cms = await renderCmsPage("sobre-nos", { jsonLd });
  if (cms) {
    return (
      <>
        <Header />
        {cms}
        <Footer />
      </>
    );
  }
  return (
    <>
      <Header />
      <main className="page-container py-14">
        <article className="prose-page mx-auto max-w-3xl">
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
          <p className="section-kicker">Sobre nós</p>
          <h1>Um portal da Quase</h1>
          <p>
            O {SITE_NAME} reúne todos os dias as vagas de emprego e os concursos na saúde no Brasil: hospitais, redes
            privadas, instituições filantrópicas e órgãos públicos. Faz parte da <a href={parent.url}>Quase</a>, um
            projeto que junta oito portais de emprego na saúde e na educação no Brasil, em Portugal, na Espanha e na
            Itália.
          </p>

          <h2>Nossa missão</h2>
          <p>
            Poupar tempo de quem procura emprego em saúde: juntar em um só site as vagas que ficam espalhadas por vários
            endereços, com filtros que fazem sentido para a área (profissão, estado, setor) e sempre com o link para a
            fonte original.
          </p>

          <h2>Hoje no {SITE_NAME}</h2>
          <ul>
            <li>
              <strong>{counts.jobs}</strong>
              {" vagas e concursos ativos"}
            </li>
            <li>
              <strong>{counts.sources}</strong>
              {" fontes consultadas"}
            </li>
            <li>
              <strong>{counts.regions}</strong>
              {" estados com pelo menos uma vaga"}
            </li>
          </ul>

          <h2>O que fazemos e o que não fazemos</h2>
          <p>
            Buscamos os anúncios nas fontes oficiais, deixamos tudo fácil de comparar (profissão, estado, setor) e
            retiramos os que já expiraram. Não escrevemos os anúncios, não selecionamos candidatos nem recebemos
            currículos: a candidatura é sempre feita no site da instituição, que é a referência para requisitos e prazos.
            Mais detalhes em <Link href="/como-funciona">Como funciona</Link> e em{" "}
            <Link href="/como-recolhemos-as-vagas">Como recolhemos as vagas</Link>.
          </p>

          <h2>Os oito portais Quase</h2>
          <ul>
            {portals.map((portal) => (
              <li key={portal.url}>
                {portal.area}, {portal.country}:{" "}
                {portal.url === SITE_URL ? <strong>{portal.name}</strong> : <a href={portal.url}>{portal.name}</a>}
              </li>
            ))}
          </ul>

          <h2>Quem está por trás</h2>
          <p>
            A Quase é uma marca da {owner.name} (NIF {parent.taxId}), com sede em {owner.address}.
          </p>

          <h2>Contato</h2>
          <p>
            Para corrigir uma vaga ou para qualquer dúvida: <a href={`mailto:${owner.email}`}>{owner.email}</a> ou a
            página <Link href="/contato">Contato</Link>. As informações legais estão em{" "}
            <Link href="/privacidade">Privacidade</Link>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
