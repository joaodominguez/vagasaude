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
const DESCRIPTION = `${SITE_NAME} é um dos oito portais da Quase: vagas de emprego e concursos na saúde em Portugal, reunidos todos os dias a partir das fontes oficiais. Quem somos, como trabalhamos e como falar connosco.`;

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
    locale: "pt_PT",
  },
};

export function generateMetadata(): Metadata {
  return cmsPageMetadata("sobre-nos", FALLBACK_METADATA);
}

// Números do dia: a página regenera-se de hora a hora (o prerender do build não tem os dados, ver package-web.sh).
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
    inLanguage: "pt-PT",
    about: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: absoluteUrl("/icon.svg"),
      email: owner.email,
      sameAs: social.map((s) => s.url),
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: owner.email, availableLanguage: "pt-PT" },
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
            O {SITE_NAME} reúne todos os dias as vagas de emprego e os concursos na saúde em Portugal: hospitais, grupos
            privados, IPSS e entidades públicas. Faz parte da <a href={parent.url}>Quase</a>, um projeto que junta oito
            portais de emprego na saúde e na educação em Portugal, Brasil, Espanha e Itália.
          </p>

          <h2>A nossa missão</h2>
          <p>
            Poupar tempo a quem procura emprego em saúde: juntar num só sítio as vagas que andam dispersas por vários
            sites, com filtros que fazem sentido para a área (profissão, distrito, setor) e sempre com a ligação à fonte
            original.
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
              {" distritos e regiões autónomas com pelo menos uma vaga"}
            </li>
          </ul>

          <h2>O que fazemos e o que não fazemos</h2>
          <p>
            Procuramos os anúncios nas fontes oficiais, tornamo-los fáceis de comparar (profissão, distrito, setor) e
            retiramos os que já expiraram. Não escrevemos os anúncios, não selecionamos candidatos nem recebemos
            currículos: a candidatura faz-se sempre no site da entidade, que é a referência para requisitos e prazos.
            Mais pormenores em <Link href="/como-funciona">Como funciona</Link> e em{" "}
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

          <h2>Contactos</h2>
          <p>
            Para corrigir uma vaga ou para qualquer questão: <a href={`mailto:${owner.email}`}>{owner.email}</a> ou a
            página <Link href="/contacto">Contacto</Link>. A informação legal está em{" "}
            <Link href="/privacidade">Privacidade</Link>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
